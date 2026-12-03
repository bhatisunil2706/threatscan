# ThreatScan setup guide

The quickest path is `./setup.sh` (see the [README](README.md)). This guide covers the same steps by hand, plus troubleshooting.

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 22 LTS (or 20.19+, 24+) | `node -v` |
| Docker | Docker Desktop or Engine with Compose | `docker compose version` |
| npm | comes with Node | `npm -v` |

Prisma 7 refuses to install on unsupported Node versions, including odd releases such as 23. With Homebrew on macOS:

```bash
brew install node@22
brew unlink node
brew link --overwrite --force node@22
hash -r && node -v
```

With nvm: `nvm install 22 && nvm use 22` (the repository has an `.nvmrc`).

## 2. Configure

```bash
cp .env.example .env
sed -i.bak "s|generate-a-secure-random-secret-here|$(openssl rand -base64 32)|" .env && rm .env.bak
```

Run the `sed` command as **one line**: if it wraps, the secret isn't written.

## 3. Start PostgreSQL

```bash
docker compose up postgres -d
```

If another PostgreSQL already uses port 5432 (common with Homebrew), publish the container on 5433 and point `.env` at it:

```bash
POSTGRES_PORT=5433 docker compose up postgres -d
# in .env: DATABASE_URL="postgresql://threatscan:threatscan_password@localhost:5433/threatscan?schema=public"
```

You can also put `POSTGRES_PORT=5433` in `.env` so Compose picks it up every time.

## 4. Install and migrate

```bash
npm install
npx prisma migrate deploy
```

`migrate deploy` should end with "All migrations have been successfully applied".

## 5. Run

```bash
npm run dev
```

Open http://localhost:3000 and register. The first account becomes the **Admin**; sign-up then closes unless `ALLOW_SELF_REGISTRATION=true`. Admins add other users under **Users**; new users set their own password at first sign-in.

## 6. Optional: demo data

```bash
npm run seed:demo            # three demo projects, owned by the first Admin
npm run seed:demo -- --reset # recreate them (only projects named "Demo: …" are removed)
```

## 7. Connect an AI provider

Under **Integrations → AI Provider**, choose one:

| Provider | What you need |
|---|---|
| OpenAI / Anthropic / GitHub Copilot | API key; model optional |
| Ollama (local) | Endpoint, e.g. `http://localhost:11434`; model name |
| OpenAI-compatible (vLLM, LM Studio, gateways) | Endpoint (`…/v1`), model, key if required |
| Amazon Bedrock | AWS region and model id; credentials from the server's AWS chain with `bedrock:InvokeModel` |

Without a provider, analysis can still run in library-only mode, and the demo seed uses it.

## 8. Optional integrations

- **GitHub / GitLab / Bitbucket** (Integrations page): repository scanning in the new-threat-model wizard, PR checks and drift alerts. Set a webhook secret and add the webhook shown on the card.
- **Jira**: push threats as issues.
- **Slack**: incoming webhook for analysis, critical-threat and drift notifications.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Prisma only supports Node.js versions 20.19+, 22.12+, 24.0+` | Switch to Node 22 (step 1), then `rm -rf node_modules && npm install`. |
| `Cannot find module 'dotenv/config'` when running Prisma | `npm install` didn't finish; fix Node first. Don't accept `npx` offering to install another Prisma version. |
| `P1010: User was denied access` | Prisma is reaching a different PostgreSQL on that port. Use `POSTGRES_PORT=5433` (step 3). |
| `P3018 … relation "diagrams" does not exist` | You're on an old checkout; pull `main`, then `npx prisma migrate resolve --rolled-back 20260522000000_diagram_threat_model_tag` and `npx prisma migrate deploy`. |
| Login works but pages redirect to `/change-password` | The account was created by an Admin with a temporary password; set a new one. |
| Analysis fails | Check **Integrations → AI Provider**; the error detail is shown on the diagram page. |

## Useful commands

```bash
npx prisma studio                 # browse the database
docker compose logs -f postgres   # database logs
docker compose down               # stop (data stays in the volume)
docker compose down -v            # stop and delete the database volume
```
