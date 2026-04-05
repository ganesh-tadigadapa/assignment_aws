#!/bin/bash

# Database Setup Script for Assignment System
# This script helps set up PostgreSQL and run migrations

echo "🗄️ Assignment System Database Setup"
echo "=================================="

# Check if PostgreSQL is running
echo "📋 Checking PostgreSQL connection..."

if command -v docker &> /dev/null; then
    echo "🐳 Docker found - checking containers..."
    if docker ps | grep -q "assignment-postgres"; then
        echo "✅ PostgreSQL container is running"
    else
        echo "🚀 Starting PostgreSQL container..."
        docker-compose up -d
        sleep 5
    fi
elif command -v psql &> /dev/null; then
    echo "✅ PostgreSQL is installed"
else
    echo "❌ PostgreSQL not found. Please install PostgreSQL or Docker"
    echo "📖 See docs/postgresql-setup.md for instructions"
    exit 1
fi

# Test database connection
echo "🔗 Testing database connection..."
if npx prisma db pull --force 2>/dev/null; then
    echo "✅ Database connection successful"
else
    echo "❌ Database connection failed"
    echo "📋 Please ensure:"
    echo "   - PostgreSQL is running on localhost:5432"
    echo "   - Database 'assignment_system' exists"
    echo "   - User 'postgres' with password 'password'"
    exit 1
fi

# Run database migration
echo "🔄 Running database migration..."
npx prisma migrate dev --name init

# Generate Prisma client
echo "📦 Generating Prisma client..."
npx prisma generate

# Start Prisma Studio (optional)
echo "🎨 Starting Prisma Studio..."
echo "📊 Database GUI will be available at: http://localhost:5555"
npx prisma studio &

echo "✅ Database setup complete!"
echo "🚀 You can now start the server with: node server-prisma.js"
