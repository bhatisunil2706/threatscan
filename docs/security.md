# Security design and threat model

This document is for security reviewers, operators and contributors. It describes what ThreatScan protects, from
whom, and how. Keep it current with every security-relevant change; [SECURITY.md](../SECURITY.md) has the summary and
how to report a vulnerability.

## What we protect

1. **Threat models and data-flow diagrams**: a map of each system's components, trust boundaries and weaknesses.
   In the wrong hands it is an attacker's to-do list.
2. **Threats and their status**: which weaknesses are still open, accepted or fixed.
3. **Integration credentials**: AI provider keys, GitHub, GitLab and Bitbucket tokens, Jira tokens, Slack webhook
   URLs and webhook secrets.
4. **Repository contents** read during scans and diagram generation.
5. **User accounts** and their roles and project scopes.

## Who we defend against

| Actor | Example goals |
| --- | --- |
| A user with access to some projects | Read or change projects outside their scope, or raise their own role |
| A Read Only user | Change threat models, threats or integrations |
| An external attacker | Take over accounts, read threat models, steal integration credentials |
| A forged webhook sender | Trigger PR checks or drift scans, or inject fake results |
| Hostile content in a repository, document or system description | Make the AI leak data, add false threats or hide real ones |
| A user-supplied URL (Jira, Git host, Slack) | Reach internal services or cloud metadata (SSRF) |
| An insider with database access | Read credentials or alter threat status |

## Access control

- **Roles.** Five global roles: Admin, Policy Manager, Security Champion, Developer and Read Only. Every API route
  checks the caller's role before doing anything; Read Only accounts can't create or change projects, threat models,
  threats or integrations.
- **Project scope.** Each user also has a scope: the whole organisation, only projects they own or belong to, or a
  custom list. Every project, threat-model and threat request is checked against it (`canAccessProject`,
  `projectScopeFilter`); only Admins bypass it. Some actions are narrower still: re-running an analysis needs the
  model's author, the project owner or a Security Champion, and project integrations need the project owner or
  creator, an Admin or a Policy Manager.
- **Organisation-wide settings** (AI provider, Git hosts, Jira, Slack, SSO) are visible and editable by Admins only.

## Authentication and sessions

- Passwords are hashed with bcrypt (cost 12); the minimum length is 8 characters.
- **Bootstrap.** The first account to register becomes the Admin, inside a database transaction so two simultaneous
  sign-ups can't both become Admin. After that, registration is closed unless `ALLOW_SELF_REGISTRATION=true`.
- **Temporary passwords.** Accounts an Admin creates must change their password at first sign-in; until they do,
  `proxy.ts` blocks every other page and API.
- **Sessions** are signed JWTs (Auth.js) in HttpOnly, `SameSite=Lax` cookies, signed with `NEXTAUTH_SECRET`, with
  Auth.js's default 30-day lifetime. Role and scope are re-read from the database on every API request, so a role
  change takes effect immediately.
- **Sign-in limits.** 10 attempts per 15 minutes per email address, plus limits on registration (10 per hour per IP)
  and password changes.

## Request integrity

- **CSRF.** Auth.js protects its own sign-in and sign-out forms with a CSRF token. API routes rely on the
  `SameSite=Lax` session cookie, which browsers don't send on cross-site POST, PUT or DELETE requests, and on
  `form-action 'self'` in the CSP.
- **Rate limits** on sign-in, registration, password changes and every expensive endpoint: AI analysis, re-runs,
  repository scans, diagram generation, imports and uploads.
- **Input validation.** Request bodies are validated with zod schemas. Diagram uploads must be PNG or JPEG, checked
  by their magic bytes as well as the declared type; requirement documents must be PDFs of at most 10 MB;
  infrastructure imports (Terraform, Kubernetes, OpenAPI) are capped at 500,000 characters.
- **Client IP.** Rate limits use the client IP from `X-Forwarded-For` only for the number of proxies set in
  `TRUSTED_PROXY_HOPS`; with the default of 0 the forwarded header is ignored, so it can't be spoofed.

## Webhooks

- GitHub and Bitbucket deliveries are verified with HMAC-SHA256 over the raw body (`X-Hub-Signature-256`) and GitLab
  with its secret token (`X-Gitlab-Token`), compared in constant time.
- A provider with no webhook secret configured refuses all deliveries: there is no unsigned mode.
- Webhooks only trigger read-only work (a PR check or a drift scan of the linked repository); they can't change
  threats or settings.

## Integrations and outbound requests

- Credentials are masked (`••••••••`) in every API response, except Slack webhook URLs (see limitations). Sending a
  masked value back keeps the stored one, so the browser never needs the real secret.
- **SSRF.** Jira, Slack and Git host URLs must be HTTPS and must not resolve to private, loopback, link-local or
  cloud-metadata addresses (`src/lib/security/ssrf.ts`). AI model server URLs may be private, because Ollama and other
  self-hosted models usually are, but cloud-metadata addresses are refused.
- **Writes to outside systems** are limited to: a comment on each pull request a PR check reviews (GitHub, GitLab,
  Bitbucket), Jira issues a user creates from a threat, and Slack messages to the configured webhook when an analysis
  finishes, drift is found or a threat changes. Give Git tokens read access to code plus permission to comment on
  pull requests, and nothing more.

## AI

- **Optional.** Library mode runs the built-in threat library with no model at all. There is no environment-variable
  fallback: AI is used only after an Admin configures a provider.
- **What is sent.** Analysis sends the form answers and the data-flow diagram. PR checks send file paths and detected
  signals, not the diff. Only repository diagrams send selected file contents (route files, models, middleware,
  manifests and README). The in-app page "AI Configuration → What is sent to the model" lists this for users.
- **Constrained output.** The threat library proposes every candidate threat; the model can confirm or reject them and
  add at most six of its own, each tied to an element of the diagram. Responses must match a strict schema (forced tool
  use for Anthropic, strict JSON schema for OpenAI) and are validated with zod, with one retry, before anything is
  stored. Unknown element IDs and malformed CWE IDs are dropped.
- **Prompt injection.** Prompts that include user or repository text mark it as data and tell the model not to follow
  instructions inside it. The model's output is only ever stored as threats and diagrams for people to review; it
  never changes settings, permissions or other threats.

## Browser security

- Content Security Policy: `default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `connect-src 'self'`,
  `frame-ancestors 'self'`, `form-action 'self'`; plus HSTS (two years, preload), `X-Frame-Options: SAMEORIGIN`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and a restrictive
  `Permissions-Policy`.
- Mermaid diagrams render with `securityLevel: "strict"`, which sanitises the SVG; React's raw-HTML escape hatch
  (`dangerouslySetInnerHTML`) isn't used.
- CSV exports neutralise formula injection: cells starting with `=`, `+`, `-`, `@`, tab or carriage return get a
  leading quote.

## Operations

- The Docker image runs as a non-root user. Docker Compose binds Postgres to `127.0.0.1` only.
- `docker-compose.prod.yml` adds Caddy with automatic HTTPS, a read-only app container with all capabilities dropped
  and `no-new-privileges`, no published app or database ports, and daily GPG-encrypted database backups with
  retention.
- CI runs type checks, unit tests, the engine evaluation, a production build and the database migrations on every pull
  request; Dependabot keeps npm packages and GitHub Actions current.

## Known limitations and planned work

- **Integration credentials are stored unencrypted** in the database. Encryption at rest with a separate key is
  planned; until then, restrict database access and protect backups (the production backups are encrypted).
- **Slack webhook URLs are returned unmasked** to whoever can manage that integration.
- **Rate limits are in memory**: they reset on restart and aren't shared between app instances.
- **Sessions can't be revoked individually** before they expire; rotating `NEXTAUTH_SECRET` signs everyone out.
- **No MFA, and no SSO sign-in yet.** SSO settings can be saved but aren't used for sign-in.
- **Password policy is length only** (8 characters), with no breached-password check.
- **Sign-in timing can reveal whether an email has an account**: unknown emails skip the bcrypt comparison.
- **No audit log** of who changed what.
- **Read Only accounts can still edit architecture diagrams** on the Diagrams pages.
- **The CSP allows inline scripts**, which Next.js currently needs; a nonce-based policy is planned.
- No independent penetration test has been done yet.
