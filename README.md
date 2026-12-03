# ThreatScan - AI-Powered Threat Modeling Automation

ThreatScan is a developer-friendly tool that automates security threat modeling using AI. It helps teams identify and mitigate security risks during the design phase, before development begins.

## Features

- **AI-Powered Analysis**: Uses OpenAI (GPT-4) and Anthropic (Claude) for intelligent threat identification
- **STRIDE Framework**: Industry-standard threat modeling methodology
- **Team Collaboration**: Multi-user support with role-based access control
- **Comprehensive Reports**: Detailed dashboards with PDF and CSV export capabilities
- **Structured Input**: Standardized PRD templates for consistent threat analysis
- **Design Phase Focus**: Shift-left security approach for early risk identification

## Tech Stack

- **Frontend**: Next.js 16 (App Router) with TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: Next.js API Routes
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: NextAuth.js
- **AI Providers**: OpenAI & Anthropic (multi-provider support)
- **Deployment**: Docker & Docker Compose

## Prerequisites

- Node.js 18+ and npm
- Docker Desktop ([Download here](https://www.docker.com/products/docker-desktop))
- OpenAI API key and/or Anthropic API key

**Note**: Make sure Docker Desktop is installed and running before proceeding with the database setup.

## Quick Start

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd threatscan
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` and add your configuration:

```env
# Database
DATABASE_URL="postgresql://threatforge:threatforge_password@localhost:5432/threatforge?schema=public"

# NextAuth
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-secret-key-here"  # Generate with: openssl rand -base64 32

# AI Providers
OPENAI_API_KEY="sk-your-openai-api-key"
ANTHROPIC_API_KEY="sk-ant-your-anthropic-api-key"

# App Config
NODE_ENV="development"
```

### 4. Start the Database

```bash
docker-compose up postgres -d
```

### 5. Run Database Migrations

```bash
npx prisma generate
npx prisma db push
```

### 6. Start the Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:3000`

## Docker Deployment

To run the entire application with Docker:

```bash
# Build and start all services
docker-compose up --build

# Run in detached mode
docker-compose up -d
```

Access the application at `http://localhost:3000`

## Project Structure

```
threatscan/
├── prisma/
│   └── schema.prisma          # Database schema
├── src/
│   ├── app/                   # Next.js App Router
│   │   ├── (auth)/            # Authentication pages
│   │   ├── (dashboard)/       # Main dashboard
│   │   └── api/               # API routes
│   ├── components/
│   │   ├── ui/                # shadcn/ui components
│   │   ├── auth/              # Authentication components
│   │   └── dashboard/         # Dashboard components
│   ├── lib/
│   │   ├── auth/              # Authentication config
│   │   ├── ai/                # AI provider abstraction (coming soon)
│   │   └── prisma.ts          # Prisma client
│   └── types/                 # TypeScript type definitions
├── docker-compose.yml
├── Dockerfile
└── README.md
```

## Standard Input Requirements

When creating a threat model, teams must provide:

### Required Inputs

1. **System Description** - What the system does and its business context
2. **Architecture Diagram** - High-level system components and boundaries
3. **Data Flow Diagram** - How data moves between components
4. **Technology Stack** - Languages, frameworks, databases, cloud services
5. **Data Classification** - Types of data handled (PII, PHI, financial, etc.)
6. **User Roles & Auth Model** - Who accesses what and how
7. **External Dependencies** - Third-party APIs, services, libraries
8. **Compliance Requirements** - SOC2, HIPAA, PCI-DSS, GDPR, etc.
9. **Deployment Model** - Cloud provider, network topology

### Optional Inputs

- Previous threat models or security reviews
- Known risk acceptances
- Business criticality rating

## Usage

### Create Your First Project

1. Register an account at `/register`
2. Log in at `/login`
3. Navigate to Dashboard
4. Click "New Project"
5. Fill in the structured input form
6. Submit for AI analysis
7. Review threats and mitigations
8. Export as PDF or CSV

### STRIDE Categories

The system analyzes threats across six categories:

- **Spoofing** - Identity verification issues
- **Tampering** - Data integrity issues
- **Repudiation** - Denial of actions
- **Information Disclosure** - Confidentiality breaches
- **Denial of Service** - Availability issues
- **Elevation of Privilege** - Authorization issues

## Development

### Database Commands

```bash
# Generate Prisma Client
npx prisma generate

# Push schema to database
npx prisma db push

# Open Prisma Studio
npx prisma studio

# Create migration
npx prisma migrate dev --name your_migration_name
```

### Build for Production

```bash
npm run build
npm start
```

## Roadmap

### Phase 1 ✅ (Completed)
- [x] Project setup
- [x] Authentication
- [x] Database schema
- [x] Basic dashboard

### Phase 2 (In Progress)
- [ ] Project CRUD operations
- [ ] Structured input wizard
- [ ] Diagram support (Mermaid)
- [ ] Input templates

### Phase 3 (Planned)
- [ ] AI provider abstraction
- [ ] STRIDE analysis prompts
- [ ] Threat parsing & risk scoring
- [ ] AI analysis engine

### Phase 4 (Planned)
- [ ] Threat table & risk matrix
- [ ] Dashboard charts
- [ ] Report view

### Phase 5 (Planned)
- [ ] PDF export
- [ ] CSV export
- [ ] JSON export

### Phase 6 (Planned)
- [ ] Team workspaces
- [ ] Role-based access control
- [ ] Review workflow
- [ ] Comments & collaboration

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.

## License

MIT

## Support

For questions or issues, please open a GitHub issue.

