const express = require('express');
const mysql = require('mysql2/promise');
const AWS = require('aws-sdk');
const multer = require('multer');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// AWS Configuration
AWS.config.update({
    region: process.env.AWS_REGION
});

const s3 = new AWS.S3();

// Database Connection
const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

const pool = mysql.createPool(dbConfig);

// File Upload Configuration
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    }
});

// JWT Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid token' });
        }
        req.user = user;
        next();
    });
};

// Initialize Database Tables
async function initializeDatabase() {
    try {
        const connection = await pool.getConnection();
        
        // Create users table
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role ENUM('student', 'faculty') NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Create submissions table
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS submissions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_email VARCHAR(255) NOT NULL,
                subject VARCHAR(255) NOT NULL,
                file_url VARCHAR(500) NOT NULL,
                file_name VARCHAR(255) NOT NULL,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (student_email) REFERENCES users(email) ON DELETE CASCADE
            )
        `);

        connection.release();
        console.log('Database tables initialized successfully');
    } catch (error) {
        console.error('Database initialization error:', error);
    }
}

// Routes

// Register User
app.post('/register', async (req, res) => {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        const connection = await pool.getConnection();
        
        // Check if user already exists
        const [existingUsers] = await connection.execute(
            'SELECT email FROM users WHERE email = ?',
            [email]
        );

        if (existingUsers.length > 0) {
            connection.release();
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert new user
        await connection.execute(
            'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
            [name, email, hashedPassword, role]
        );

        connection.release();

        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Login User
app.post('/login', async (req, res) => {
    try {
        const { email, password, role } = req.body;

        if (!email || !password || !role) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        const connection = await pool.getConnection();
        
        const [users] = await connection.execute(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );

        connection.release();

        if (users.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const user = users[0];

        // Check password and role
        const isValidPassword = await bcrypt.compare(password, user.password);
        
        if (!isValidPassword || user.role !== role) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { 
                email: user.email, 
                name: user.name, 
                role: user.role 
            },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                email: user.email,
                name: user.name,
                role: user.role
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Upload Assignment
app.post('/upload', authenticateToken, upload.single('file'), async (req, res) => {
    try {
        const { subject } = req.body;
        const file = req.file;

        if (!subject || !file) {
            return res.status(400).json({ error: 'Subject and file are required' });
        }

        // Upload file to S3
        const fileName = `${Date.now()}-${file.originalname}`;
        const s3Params = {
            Bucket: process.env.S3_BUCKET_NAME,
            Key: fileName,
            Body: file.buffer,
            ContentType: file.mimetype,
            ACL: 'private'
        };

        const s3Result = await s3.upload(s3Params).promise();
        const fileUrl = s3Result.Location;

        // Save submission to database
        const connection = await pool.getConnection();
        await connection.execute(
            'INSERT INTO submissions (student_email, subject, file_url, file_name) VALUES (?, ?, ?, ?)',
            [req.user.email, subject, fileUrl, file.originalname]
        );
        connection.release();

        res.status(201).json({
            message: 'Assignment uploaded successfully',
            fileUrl: fileUrl
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Student Submissions
app.get('/student/submissions', authenticateToken, async (req, res) => {
    try {
        const connection = await pool.getConnection();
        const [submissions] = await connection.execute(
            'SELECT * FROM submissions WHERE student_email = ? ORDER BY timestamp DESC',
            [req.user.email]
        );
        connection.release();

        res.json(submissions);
    } catch (error) {
        console.error('Student submissions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Faculty Submissions
app.get('/faculty/submissions', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'faculty') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const connection = await pool.getConnection();
        const [submissions] = await connection.execute(`
            SELECT s.*, u.name as student_name 
            FROM submissions s 
            JOIN users u ON s.student_email = u.email 
            ORDER BY s.timestamp DESC
        `);
        connection.release();

        res.json(submissions);
    } catch (error) {
        console.error('Faculty submissions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health Check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Initialize and Start Server
async function startServer() {
    await initializeDatabase();
    
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
        console.log(`Health check available at http://localhost:${PORT}/health`);
    });
}

startServer().catch(console.error);

module.exports = app;
