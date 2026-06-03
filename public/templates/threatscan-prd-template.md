# ThreatScan PRD Template

Use this template to document your product requirements. Upload the completed PDF to ThreatScan to
enrich the AI STRIDE analysis with requirement-level context.

---

## 1. System Overview

Describe the system being built: its purpose, primary users, and business context.

> Example: A B2B SaaS platform that allows enterprises to manage employee expense reports.
> The system processes financial transactions and stores sensitive employee data.

---

## 2. User Roles & Personas

List all types of users and their access levels.

| Role | Description | Trust Level |
|------|-------------|-------------|
| Admin | Full system access, manages users and settings | High |
| Employee | Submits expense reports, views own data | Low |
| Finance Manager | Approves reports, views team data | Medium |
| API Client | Machine-to-machine integration | Variable |

---

## 3. Functional Requirements

Key features the system must support.

- FR-001: Users must authenticate via SSO or email/password with MFA
- FR-002: Expense reports must be approved by a finance manager before reimbursement
- FR-003: All monetary amounts must be stored in the system of record currency (USD)
- FR-004: Audit logs must capture every state change on expense reports
- FR-005: File attachments (receipts) must be stored encrypted at rest

---

## 4. Data & Storage

What data does the system collect, process, or store?

### Data Types
- **PII**: Employee names, email addresses, home addresses, employee IDs
- **Financial**: Transaction amounts, bank account details (masked), card numbers (tokenised)
- **Credentials**: Hashed passwords, OAuth tokens, API keys (vault-stored)
- **Documents**: Receipt images and PDF attachments

### Storage Systems
- PostgreSQL (primary datastore, encrypted at rest)
- AWS S3 (receipt attachments, server-side encryption)
- Redis (session cache, no persistent sensitive data)

### Data Retention
- Active records: indefinitely while account is active
- Deleted records: 90-day soft delete, then hard purge
- Audit logs: 7 years (compliance)

---

## 5. Integrations & External Services

Third-party services the system depends on.

| Service | Purpose | Data Shared | Auth Method |
|---------|---------|-------------|-------------|
| Stripe | Payment processing | Card tokens, amounts | API Key (server-side) |
| SendGrid | Transactional email | Email address, report summary | API Key |
| Auth0 | SSO / Identity | User profile, email | OAuth 2.0 PKCE |
| AWS S3 | File storage | Receipt files | IAM Role |
| Datadog | Observability | Logs, metrics (no PII) | API Key |

---

## 6. Authentication & Authorization

Describe how users authenticate and how access is controlled.

- **Authentication**: OAuth 2.0 (Auth0) + local email/password fallback with bcrypt hashing
- **MFA**: TOTP required for Admin and Finance Manager roles
- **Session management**: JWT (15 min expiry) + rotating refresh tokens (7 days)
- **Authorization model**: RBAC — roles assigned per organisation, permissions checked server-side
- **API access**: Bearer tokens issued via OAuth 2.0 client credentials flow

---

## 7. Compliance & Regulatory Requirements

List applicable regulations and internal policies.

- **PCI-DSS SAQ-A**: We use Stripe.js tokenisation; card data never touches our servers
- **GDPR / CCPA**: Right to erasure implemented; DPA in place with all sub-processors
- **SOC 2 Type II**: Annual audit; controls documented in Vanta
- **Internal**: Password policy (12+ chars, complexity), 90-day secret rotation

---

## 8. Deployment & Infrastructure

How and where is the system deployed?

- **Environment**: Production (AWS us-east-1) + Staging (AWS us-east-1)
- **Compute**: ECS Fargate (containerised, no SSH access)
- **Networking**: VPC with private subnets for DB; WAF in front of ALB
- **Secrets**: AWS Secrets Manager (no secrets in environment variables)
- **CI/CD**: GitHub Actions → ECR → ECS Blue/Green deployment
- **Backups**: RDS automated backups (daily, 35-day retention), point-in-time recovery enabled

---

## 9. Known Risks & Assumptions

Document known security risks, open questions, or architectural assumptions.

- **Risk**: Third-party OAuth provider outage could block all logins — mitigation: fallback local auth
- **Risk**: Receipt images could contain sensitive personal data beyond what is required
- **Assumption**: All internal services communicate over private VPC — no mTLS currently
- **Open**: File upload virus scanning not yet implemented — planned for Q3
- **Open**: Rate limiting on the export API endpoint needs to be defined

---

*Template version 1.0 — ThreatScan*
