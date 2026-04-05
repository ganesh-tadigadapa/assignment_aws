-- Initialization script for PostgreSQL database
-- This script runs when the container starts

-- Create database if it doesn't exist
-- (Handled automatically by POSTGRES_DB environment variable)

-- Enable UUID extension for future use
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create indexes for better performance
-- (These will be created by Prisma migrations)

-- Log database creation
\echo 'Assignment System database initialized successfully';
