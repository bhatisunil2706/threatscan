# ThreatScan Setup Guide

## What We've Built - Phase 1 Complete! ✅

You now have a fully functional foundation for the ThreatScan AI-powered threat modeling tool:

### ✅ Completed Features

1. **Next.js 14 Application**
   - TypeScript configured
   - App Router architecture
   - Tailwind CSS styling
   - shadcn/ui component library

2. **Database Schema (Prisma + PostgreSQL)**
   - Users with authentication
   - Teams with role-based access (Admin, Security Lead, Developer)
   - Projects with status tracking
   - Threat Models with comprehensive fields
   - Threats with STRIDE categorization
   - Comments for collaboration

3. **Authentication System (NextAuth.js)**
   - Email/password login
   - User registration
   - Protected dashboard routes
   - Session management

4. **Dashboard UI**
   - Responsive sidebar navigation
   - User profile dropdown
   - Dashboard overview page
   - Authentication pages (login/register)

5. **Docker Configuration**
   - PostgreSQL container setup
   - Application containerization
   - docker-compose for easy deployment

6. **Developer Experience**
   - Environment configuration
   - Comprehensive README
   - Database helper scripts
   - TypeScript type safety

---

## Next Steps to Get Running

### Step 1: Install Docker Desktop

If you haven't already, download and install Docker Desktop:
- **macOS**: https://www.docker.com/products/docker-desktop
- After installation, open Docker Desktop and ensure it's running

### Step 2: Start the Database

```bash
cd /Users/sunil.bhati/Documents/threatmodelling

# Start PostgreSQL
docker compose up postgres -d

# Verify it's running
docker compose ps
```

### Step 3: Initialize the Database

```bash
# Push the schema to the database
npm run db:push
```

### Step 4: Generate a Secure NextAuth Secret

```bash
# On macOS/Linux
openssl rand -base64 32
```

Copy the output and update your `.env` file:

```env
NEXTAUTH_SECRET="paste-the-generated-secret-here"
```

### Step 5: Start the Development Server

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

### Step 6: Create Your First Account

1. Navigate to http://localhost:3000
2. You'll be redirected to the dashboard (which requires login)
3. Click "Sign up" to create an account
4. After registration, log in with your credentials
5. You'll see the ThreatScan dashboard!

---

## What's Next - Phase 2 Preview

The next phase will implement:

### Projects Module
- Create/edit/delete projects
- Project listing page
- Project detail view

### Threat Model Input Wizard
- Step-by-step form for required inputs:
  - System description
  - Architecture diagrams (Mermaid support)
  - Data flow diagrams
  - Technology stack selection
  - Data classification
  - User roles & authentication
  - External dependencies
  - Compliance requirements
  - Deployment model
- Input templates for common architectures

### AI Integration Foundation
- Multi-provider abstraction layer
- OpenAI integration
- Anthropic integration
- Provider selection per project

---

## Useful Commands

### Database
```bash
# Generate Prisma Client
npm run db:generate

# Push schema changes
npm run db:push

# Open Prisma Studio (visual database editor)
npm run db:studio

# Create a migration
npm run db:migrate
```

### Docker
```bash
# Start all services
docker compose up -d

# Start only database
docker compose up postgres -d

# Stop all services
docker compose down

# View logs
docker compose logs -f

# Restart services
docker compose restart
```

### Development
```bash
# Start dev server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linter
npm run lint
```

---

## Database Schema Overview

### User
- id, email, name, password
- Created projects, team memberships, comments

### Team
- id, name, description
- Members with roles, associated projects

### TeamMember
- Links users to teams with roles (Admin, Security Lead, Developer)

### Project
- id, name, description, status
- Creator, team, threat models
- Status: Draft → In Review → Approved → Archived

### ThreatModel
- System description, diagrams, tech stack
- AI analysis results (STRIDE)
- Review status and workflow

### Threat
- STRIDE categorized threats
- Risk level, likelihood, impact
- Mitigation status tracking

### Comment
- Collaboration on threat models
- User and timestamp tracking

---

## Project Structure

```
/Users/sunil.bhati/Documents/threatmodelling/
├── prisma/
│   └── schema.prisma              # Database schema
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/            # Login page
│   │   │   └── register/         # Registration page
│   │   ├── (dashboard)/
│   │   │   ├── dashboard/        # Main dashboard
│   │   │   └── layout.tsx        # Dashboard layout with nav
│   │   ├── api/
│   │   │   └── auth/
│   │   │       ├── [...nextauth]/ # NextAuth handler
│   │   │       └── register/     # Registration API
│   │   ├── layout.tsx            # Root layout
│   │   └── page.tsx              # Redirects to dashboard
│   ├── components/
│   │   ├── ui/                   # shadcn/ui components
│   │   └── auth/                 # Auth provider
│   ├── lib/
│   │   ├── auth/
│   │   │   └── config.ts         # NextAuth configuration
│   │   ├── prisma.ts             # Prisma client
│   │   └── utils.ts              # Utility functions
│   └── types/
│       └── next-auth.d.ts        # NextAuth type extensions
├── docker-compose.yml
├── Dockerfile
├── .env
├── .env.example
├── README.md
└── SETUP_GUIDE.md                # This file
```

---

## Troubleshooting

### Database Connection Issues

If you see "Can't reach database server":
1. Ensure Docker Desktop is running
2. Check if PostgreSQL container is up: `docker compose ps`
3. Verify DATABASE_URL in `.env` matches docker-compose.yml

### NextAuth Errors

If you see "Invalid session" or auth errors:
1. Ensure NEXTAUTH_SECRET is set in `.env`
2. Ensure NEXTAUTH_URL matches your app URL
3. Clear browser cookies and try again

### Prisma Generation Errors

If you see Prisma Client errors:
1. Run `npm run db:generate` to regenerate the client
2. Restart your dev server
3. Check that schema.prisma has no syntax errors

---

## Support

Phase 1 is complete! You have a solid foundation for building the AI threat modeling features in Phase 2.

For questions or issues:
1. Check the main README.md
2. Review this setup guide
3. Check Prisma docs: https://www.prisma.io/docs
4. Check NextAuth docs: https://next-auth.js.org
5. Check Next.js docs: https://nextjs.org/docs
