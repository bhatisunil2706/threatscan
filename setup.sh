#!/bin/bash

# ThreatForge Quick Start Script
# This script helps you get ThreatForge up and running quickly

set -e

echo "🛡️  ThreatForge Setup Assistant"
echo "================================"
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running!"
    echo "Please install and start Docker Desktop:"
    echo "https://www.docker.com/products/docker-desktop"
    echo ""
    exit 1
fi

echo "✅ Docker is running"

# Check if .env exists
if [ ! -f .env ]; then
    echo ""
    echo "📝 Creating .env file from .env.example..."
    cp .env.example .env
    
    # Generate a random secret
    SECRET=$(openssl rand -base64 32)
    
    # Update the .env file with the generated secret
    if [[ "$OSTYPE" == "darwin"* ]]; then
        sed -i '' "s/generate-a-secure-random-secret-here/$SECRET/" .env
    else
        sed -i "s/generate-a-secure-random-secret-here/$SECRET/" .env
    fi
    
    echo "✅ Created .env file with generated NEXTAUTH_SECRET"
    echo ""
    echo "⚠️  IMPORTANT: Add your AI provider API keys to .env:"
    echo "   - OPENAI_API_KEY"
    echo "   - ANTHROPIC_API_KEY"
    echo ""
else
    echo "✅ .env file exists"
fi

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo ""
    echo "📦 Installing dependencies..."
    npm install
    echo "✅ Dependencies installed"
else
    echo "✅ Dependencies already installed"
fi

# Start PostgreSQL
echo ""
echo "🐘 Starting PostgreSQL database..."
docker compose up postgres -d

# Wait for PostgreSQL to be ready
echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

# Check if database is ready
until docker compose exec -T postgres pg_isready -U threatforge > /dev/null 2>&1; do
    echo "   Still waiting..."
    sleep 2
done

echo "✅ PostgreSQL is ready"

# Generate Prisma Client
echo ""
echo "🔧 Generating Prisma Client..."
npm run db:generate

# Push schema to database
echo ""
echo "🗄️  Pushing schema to database..."
npm run db:push

echo ""
echo "================================"
echo "🎉 Setup Complete!"
echo "================================"
echo ""
echo "To start the development server:"
echo "  npm run dev"
echo ""
echo "Then open http://localhost:3000 in your browser"
echo ""
echo "📚 Check SETUP_GUIDE.md for detailed instructions"
echo ""
