const express = require('express');
const { PrismaClient } = require('@prisma/client');
const AWS = require('aws-sdk');
const multer = require('multer');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Prisma Client
const prisma = new PrismaClient();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// AWS Configuration
AWS.config.update({
    region: process.env.AWS_REGION
});

const s3 = new AWS.S3();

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

// Test Database Connection
async function testDatabaseConnection() {
    try {
        await prisma.$connect();
        console.log('✅ Database connected successfully');
    } catch (error) {
        console.error('❌ Database connection failed:', error);
        process.exit(1);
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

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create new user
        const user = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                role: role.toUpperCase()
            }
        });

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

        const user = await prisma.user.findUnique({
            where: { email }
        });

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Check password and role
        const isValidPassword = await bcrypt.compare(password, user.password);
        
        if (!isValidPassword || user.role !== role.toUpperCase()) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { 
                email: user.email, 
                name: user.name, 
                role: user.role.toLowerCase()
            },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                email: user.email,
                name: user.name,
                role: user.role.toLowerCase()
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

        if (!subject) {
            return res.status(400).json({ error: 'Subject is required' });
        }

        // For local development, simulate file upload
        // In production, this would upload to S3
        const mockFileName = file ? file.originalname : `assignment-${Date.now()}.pdf`;
        const mockFileUrl = `https://assignment-submissions-bucket.s3.amazonaws.com/${mockFileName}`;

        // Create submission record
        const submission = await prisma.submission.create({
            data: {
                studentEmail: req.user.email,
                subject,
                fileUrl: mockFileUrl,
                fileName: mockFileName
            },
            include: {
                user: {
                    select: {
                        name: true,
                        email: true
                    }
                }
            }
        });

        res.status(201).json({
            message: 'Assignment uploaded successfully',
            submission
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Student Submissions
app.get('/student/submissions', authenticateToken, async (req, res) => {
    try {
        const submissions = await prisma.submission.findMany({
            where: {
                studentEmail: req.user.email
            },
            orderBy: {
                timestamp: 'desc'
            }
        });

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

        const submissions = await prisma.submission.findMany({
            include: {
                user: {
                    select: {
                        name: true,
                        email: true
                    }
                }
            },
            orderBy: {
                timestamp: 'desc'
            }
        });

        res.json(submissions);
    } catch (error) {
        console.error('Faculty submissions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health Check
app.get('/health', async (req, res) => {
    try {
        // Test database connection
        await prisma.$queryRaw`SELECT 1`;
        
        const userCount = await prisma.user.count();
        const submissionCount = await prisma.submission.count();

        res.json({ 
            status: 'OK', 
            timestamp: new Date().toISOString(),
            database: 'connected',
            users: userCount,
            submissions: submissionCount
        });
    } catch (error) {
        res.status(500).json({ 
            status: 'ERROR', 
            timestamp: new Date().toISOString(),
            database: 'disconnected',
            error: error.message
        });
    }
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('Shutting down gracefully...');
    await prisma.$disconnect();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('Shutting down gracefully...');
    await prisma.$disconnect();
    process.exit(0);
});

// Start Server
async function startServer() {
    await testDatabaseConnection();
    
    app.listen(PORT, () => {
        console.log(`🚀 Server running on port ${PORT}`);
        console.log(`📊 Health check: http://localhost:${PORT}/health`);
        console.log(`🗄️ Database: PostgreSQL with Prisma`);
    });
}

startServer().catch(console.error);

module.exports = app;
