<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-lockup-dark.svg">
    <img src="docs/images/logo-lockup.svg" alt="ThreatScan" width="330">
  </picture>
</h1>

**Open-source, diagram-first threat modeling for application security, privacy and AI systems.**

ThreatScan turns a description of your system into a data-flow diagram, lets your team confirm it, and then analyses every element against a curated threat library: STRIDE for application security, LINDDUN for privacy, and OWASP Top 10 for LLM Applications / MITRE ATLAS for AI. An AI model reviews the candidates and makes them specific to your system; findings carry CWE, CAPEC and compliance references. Pull-request checks and architecture-drift alerts keep the model current as the code changes.

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![CI](https://github.com/bhatisunil2706/threatscan/actions/workflows/ci.yml/badge.svg)](https://github.com/bhatisunil2706/threatscan/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-2ea44f.svg)](https://bhatisunil2706.github.io/threatscan/)

**[▶ Try the live demo](https://bhatisunil2706.github.io/threatscan/)**: the real interface with sample data for a fictional company. No sign-up; read-only.

![ThreatScan dashboard](docs/images/dashboard.png)

[![Watch the 30-second tour](docs/images/video-poster.jpg)](https://bhatisunil2706.github.io/threatscan/threatscan-demo.mp4)

## Why ThreatScan

- **Diagram first, not chat first.** Threats are tied to the elements and flows of a data-flow diagram your team has confirmed, so every finding says *where* the risk is, and re-runs are repeatable.
- **Security, privacy and AI in one model.** STRIDE, LINDDUN and the OWASP Top 10 for LLM Applications / MITRE ATLAS run side by side on the same diagram.
- **AI optional, never in charge.** A curated library proposes every threat; a model of your choice (or none) reviews and sharpens them through validated, structured output.
- **Keeps up with the code.** PR checks and architecture-drift alerts tell you when a threat model needs another look.
- **Self-hosted.** Your architecture and weaknesses stay on your infrastructure. See [SECURITY.md](SECURITY.md) and [docs/security.md](docs/security.md).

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

<table>
  <tr>
    <td><img src="docs/images/dfd.png" alt="Data-flow diagram editor with trust zones"></td>
    <td><img src="docs/images/threats.png" alt="Threats for an AI support assistant, with CWE and CAPEC"></td>
  </tr>
  <tr>
    <td><img src="docs/images/issues.png" alt="Issues across all projects"></td>
    <td><img src="docs/images/diagrams.png" alt="Architecture diagram generated from a repository"></td>
  </tr>
</table>

## Quick start

Requirements: **Node.js 22 LTS** (20.19+ or 24+ also work; Prisma doesn't support odd releases like 23), **Docker**, and **npm**.

```bash
git clone https://github.com/bhatisunil2706/threatscan.git
cd threatscan
./setup.sh          # creates .env, starts PostgreSQL, installs, migrates
npm run dev
```

Open http://localhost:3000 and **register. The first account becomes the Admin**; after that, sign-up is closed unless you enable it.

To explore with sample data (three systems covering STRIDE, LINDDUN and AI, no AI key needed), run
`./setup.sh --demo`, or after registering:

```bash
npm run seed:demo        # --reset to recreate the demo projects
```

The demo projects belong to the first Admin (or `SEED_ADMIN_EMAIL`), and only projects named `Demo: …` are ever removed.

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

## Production

```bash
cp .env.example .env      # set NEXTAUTH_SECRET and the values in the "Production" section
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

This adds Caddy with automatic HTTPS for `DOMAIN`, runs database migrations in a one-shot container before the app
starts, keeps the app and database off the public network, runs containers read-only with all capabilities dropped,
and takes daily GPG-encrypted database backups into `./backups`. Startup refuses to continue without
`POSTGRES_PASSWORD`, `NEXTAUTH_SECRET`, `DOMAIN`, `ACME_EMAIL` and `BACKUP_PASSPHRASE`. Keep the backup passphrase
somewhere other than the server: the backups contain your threat models and integration credentials.

For a plain setup, `docker compose up -d` runs PostgreSQL and the app on port 3000; apply migrations first with
`DATABASE_URL=... npx prisma migrate deploy`. Put it behind HTTPS and set `TRUSTED_PROXY_HOPS` to the number of
proxies in front of it.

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
| `demo/` | Builds the static live demo and the tour video from a recording of the real app |
| `deploy/` | Caddyfile and backup script for `docker-compose.prod.yml` |
| `docs/` | Security design and threat model, colour palette, screenshots |

## Development

```bash
npm run typecheck   # TypeScript
npm test            # unit tests
npm run eval        # golden threat models (library mode); add -- --ai with EVAL_PROVIDER / EVAL_API_KEY
npm run lint
npm run build
```

- **Update the live demo and tour video:** see [demo/README.md](demo/README.md).

![Dashboard in dark mode](docs/images/dashboard-dark.png)

## Contributing

Contributions are welcome, especially threat-library patterns, golden threat models and integrations. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Security

Report vulnerabilities privately through [GitHub's private reporting](https://github.com/bhatisunil2706/threatscan/security/advisories/new). How ThreatScan protects your data, and its known limitations, are in [SECURITY.md](SECURITY.md); the full design is in [docs/security.md](docs/security.md).

## Project status

ThreatScan is young and moving fast. The analysis engine, threat library and integrations are covered by unit tests and a golden-model evaluation in CI, but there has been no independent penetration test yet, and the [known limitations](SECURITY.md#known-limitations) matter for production use. Threat-library content is written by the project from public sources (CWE, CAPEC, OWASP, MITRE ATLAS, LINDDUN); review findings before relying on them.

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attributions. CWE, CAPEC and MITRE ATLAS are maintained by The MITRE Corporation; the OWASP Top 10 lists by the OWASP Foundation; LINDDUN by KU Leuven. ThreatScan is not affiliated with or endorsed by them.
