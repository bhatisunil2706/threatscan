# ThreatScan

**Open-source, diagram-first threat modeling for application security, privacy and AI systems.**

ThreatScan turns a description of your system into a data-flow diagram, lets your team confirm it, and then analyses every element against a curated threat library: STRIDE for application security, LINDDUN for privacy, and OWASP Top 10 for LLM Applications / MITRE ATLAS for AI. An AI model reviews the candidates and makes them specific to your system; findings carry CWE, CAPEC and compliance references. Pull-request checks and architecture-drift alerts keep the model current as the code changes.

[![CI](https://github.com/bhatisunil2706/threatscan/actions/workflows/ci.yml/badge.svg)](https://github.com/bhatisunil2706/threatscan/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

![Data-flow diagram editor](docs/images/dfd-editor.png)

## Features

- **Diagram first.** A draft data-flow diagram (trust zones, processes, data stores, external entities, flows with data classes, encryption and authentication) is built from your inputs. Edit it in the browser, confirm it, and the analysis runs against exactly that diagram.
- **Three analysis engines.**
  - *Application security*: STRIDE per element.
  - *Privacy*: LINDDUN, wherever personal data is handled.
  - *AI security*: OWASP Top 10 for LLM Applications (2025) and MITRE ATLAS, for LLMs, agents, models, training data and vector stores.
- **Grounded, repeatable findings.** A threat library proposes candidates for each element with CWE, CAPEC and OWASP references. The AI keeps, rejects or sharpens them through structured output. A library-only mode needs no AI at all.
- **Re-runs keep your work.** Threats keep their status, notes, assignee and Jira link across re-analysis.
- **Many inputs.** Questionnaire, requirements document (PDF), architecture image, repository scan (GitHub, GitLab, Bitbucket), Terraform, Kubernetes manifests and OpenAPI specs.
- **Pull-request checks.** Webhooks comment on PRs whose changes need a threat-model review.
- **Architecture drift alerts.** Pushes to the default branch are compared with the last scan; new services, exposure or dependencies flag the threat model as out of date.
- **Guidance for coding agents.** Export open mitigations as `AGENTS.md`, `CLAUDE.md`, Cursor rules or Copilot instructions.
- **Compliance mapping.** Filter threats by PCI DSS v4.0, GDPR, ISO/IEC 27001:2022, NIST CSF 2.0 and SOC 2 controls.
- **Your choice of model.** OpenAI, Anthropic, GitHub Copilot, Amazon Bedrock, Ollama or any OpenAI-compatible server. Self-hosted end to end if you want.
- **Team workflow.** Five roles with organisation-wide, own-projects or custom scope; comments, assignees, Slack and Jira; PDF, CSV and JSON reports; light and dark mode.

![Threat model](docs/images/threat-model.png)

## Quick start

Requirements: **Node.js 22 LTS** (20.19+ or 24+ also work; Prisma doesn't support odd releases like 23), **Docker**, and **npm**.

```bash
git clone https://github.com/bhatisunil2706/threatscan.git
cd threatscan
./setup.sh          # creates .env, starts PostgreSQL, installs, migrates
npm run dev
```

Open http://localhost:3000 and **register. The first account becomes the Admin**; after that, sign-up is closed unless you enable it.

To explore with sample data (three systems covering STRIDE, LINDDUN and AI, no AI key needed):

```bash
npm run seed:demo
```

Then connect an AI provider under **Integrations → AI Provider**. Manual steps and troubleshooting are in [SETUP_GUIDE.md](SETUP_GUIDE.md).

## How it works

1. **Describe the system:** fill in the wizard, upload a requirements document or architecture image, scan a repository, or import Terraform / Kubernetes / OpenAPI.
2. **Review the diagram:** ThreatScan drafts a data-flow diagram. Fix elements, zones and flows, tag personal data, LLMs and so on, and confirm it.
3. **Analyse:** choose engines. The library enumerates candidates per element; the AI reviews them in batches and adds anything missing. Every threat gets a stable fingerprint, risk score, CWE/CAPEC and compliance tags.
4. **Act:** assign, comment, push to Jira, export reports or coding-agent guidance.
5. **Stay current:** link the repository; PR checks and drift alerts tell you when the model needs another look.

## Configuration

Settings live in `.env` (see [.env.example](.env.example)). Integrations and AI providers are configured in the app by an Admin and stored in the database.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_SECRET` / `NEXTAUTH_URL` | Session signing secret and public URL |
| `ALLOW_SELF_REGISTRATION` | `true` to let anyone sign up after the first Admin (default `false`) |
| `TRUSTED_PROXY_HOPS` | Reverse proxies in front of the app, for rate limiting (default `0`) |
| `POSTGRES_PORT` / `POSTGRES_PASSWORD` | Docker Compose database port and password |
| `DEFAULT_ANTHROPIC_MODEL`, `DEFAULT_OPENAI_MODEL`, `DEFAULT_OLLAMA_MODEL` | Fallback model names |
| `AWS_REGION` | Region for Amazon Bedrock (credentials come from the AWS chain) |
| `NEXT_PUBLIC_REPORT_LOGO_URL`, `NEXT_PUBLIC_REPORT_FOOTER` | Optional logo and footer for PDF reports |

## Pull-request checks and drift alerts

1. Connect GitHub, GitLab or Bitbucket under **Integrations** and set a webhook secret.
2. In the Git host, add a webhook to `https://<your-host>/api/webhooks/git/<github|gitlab|bitbucket>` with that secret, for pull/merge request and push events.
3. On a project, link the repository under **Repositories** and choose which threat model to flag on drift. Without webhooks, use **Check now**.

## Deployment

`docker compose up -d` runs PostgreSQL and the app (port 3000). Apply migrations before the first start, from a machine with the repository:

```bash
DATABASE_URL="postgresql://threatscan:<password>@<db-host>:5432/threatscan" npx prisma migrate deploy
```

In production, set a strong `NEXTAUTH_SECRET` and `POSTGRES_PASSWORD`, put the app behind HTTPS, and set `TRUSTED_PROXY_HOPS`. See [SECURITY.md](SECURITY.md) for hardening notes.

## Project layout

| Path | What's there |
|---|---|
| `src/lib/analysis/` | Engine: diagram model, threat library, candidates, AI review, persistence, risk and compliance |
| `src/lib/inputs/` | Terraform, Kubernetes and OpenAPI importers |
| `src/lib/integrations/` | Git hosts (GitHub, GitLab, Bitbucket), Slack |
| `src/lib/prcheck/` | Webhooks, PR checks, drift detection |
| `src/app/api/` | API routes |
| `src/app/(dashboard)/` | Web app |
| `src/app/(docs)/` | In-app documentation (`/docs`) |
| `prisma/` | Schema and migrations |
| `scripts/` | Demo seed, golden-model evaluation |

## Development

```bash
npm run typecheck   # TypeScript
npm test            # unit tests
npm run eval        # golden threat models (library mode); add -- --ai with EVAL_PROVIDER / EVAL_API_KEY
npm run lint
npm run build
```

![Dashboard in dark mode](docs/images/dashboard-dark.png)

## Contributing

Contributions are welcome, especially threat-library patterns, golden threat models and integrations. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attributions. CWE, CAPEC and MITRE ATLAS are maintained by The MITRE Corporation; the OWASP Top 10 lists by the OWASP Foundation; LINDDUN by KU Leuven. ThreatScan is not affiliated with or endorsed by them.
