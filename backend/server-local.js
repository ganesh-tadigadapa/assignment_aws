const express = require('express');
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

// In-memory storage for local testing
const users = [];
const submissions = [];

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

// Routes

// Register User
app.post('/register', async (req, res) => {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Check if user already exists
        const existingUser = users.find(u => u.email === email);
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Add new user
        const newUser = {
            id: users.length + 1,
            name,
            email,
            password: hashedPassword,
            role,
            created_at: new Date()
        };

        users.push(newUser);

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

        const user = users.find(u => u.email === email);

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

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

// Upload Assignment (Mock S3)
app.post('/upload', authenticateToken, async (req, res) => {
    try {
        const { subject } = req.body;

        if (!subject) {
            return res.status(400).json({ error: 'Subject is required' });
        }

        // Mock file upload - in real scenario, file would be uploaded to S3
        const mockFileName = `assignment-${Date.now()}.pdf`;
        const mockFileUrl = `https://assignment-submissions-bucket.s3.amazonaws.com/${mockFileName}`;

        // Save submission to in-memory storage
        const submission = {
            id: submissions.length + 1,
            student_email: req.user.email,
            subject: subject,
            file_url: mockFileUrl,
            file_name: mockFileName,
            timestamp: new Date()
        };

        submissions.push(submission);

        res.status(201).json({
            message: 'Assignment uploaded successfully',
            fileUrl: mockFileUrl
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Student Submissions
app.get('/student/submissions', authenticateToken, async (req, res) => {
    try {
        const userSubmissions = submissions.filter(s => s.student_email === req.user.email);
        res.json(userSubmissions);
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

        // Add student names to submissions
        const submissionsWithNames = submissions.map(s => {
            const user = users.find(u => u.email === s.student_email);
            return {
                ...s,
                student_name: user ? user.name : 'Unknown'
            };
        });

        res.json(submissionsWithNames);
    } catch (error) {
        console.error('Faculty submissions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health Check
app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        timestamp: new Date().toISOString(),
        users: users.length,
        submissions: submissions.length
    });
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Health check available at http://localhost:${PORT}/health`);
    console.log('Local development mode - using in-memory storage');
});

module.exports = app;
