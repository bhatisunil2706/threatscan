# Security policy

## Reporting a vulnerability

Please report (suspected) security vulnerabilities privately through
**[GitHub's private reporting](https://github.com/bhatisunil2706/threatscan/security/advisories/new)**, not in a
public issue. You will receive a response within 48 hours. If the issue is confirmed, a patch will be released as
soon as possible, depending on complexity. You'll be credited in the advisory unless you ask not to be.

Helpful details: the affected commit, how ThreatScan was deployed, steps to reproduce or a proof of concept, and the
impact you expect.

## Supported versions

Only the latest commit on `main` receives security fixes. Watch the repository to hear about them.

## Scope

In scope: the application code in this repository (API routes, authentication and access control, webhooks,
integrations, the analysis engine and the Docker setup). Out of scope: vulnerabilities in the third-party services
ThreatScan connects to (AI providers, Git hosts, Jira, Slack), and findings that need an already compromised admin
account or server.

## How ThreatScan protects your data

| Area | Control |
| --- | --- |
| Access control | Four roles (Admin, Security Champion, Developer, Viewer) checked on every API route. Project data is also checked per project: users see only projects they own or belong to, unless they are Admin or Security Champion. |
| Accounts | bcrypt password hashes (cost 12); sign-up is closed after the first Admin unless `ALLOW_SELF_REGISTRATION=true`; accounts created by an Admin must change their temporary password at first sign-in. |
| Sign-in and abuse | Rate limits on sign-in (10 attempts per 15 minutes per email), registration, password changes and the expensive AI and scan endpoints. Client IPs are taken from proxy headers only for the number of hops set in `TRUSTED_PROXY_HOPS`. |
| Sessions | Signed JWT sessions (NextAuth) in HttpOnly cookies, signed with `NEXTAUTH_SECRET`. |
| Webhooks | GitHub and Bitbucket payloads are verified with HMAC-SHA256 signatures and GitLab with its secret token, all compared in constant time. Unsigned or wrongly signed requests are rejected. |
| Secrets | API keys and tokens for AI providers and integrations are never returned to the browser: the API masks them, and a masked value sent back keeps the stored one. |
| Outbound requests | User-supplied URLs (Jira, Git hosts, webhooks) must be HTTPS and must not point at private, loopback, link-local or cloud-metadata addresses (SSRF protection). |
| AI analysis | AI is optional; library mode runs with no model at all. Analysis sends the form answers and diagram, PR checks send file paths and detected signals rather than the diff, and only repository diagrams send selected file contents (see "What is sent to the model" under Docs → AI Configuration). Model output must match a strict schema and is validated before it is stored, and every threat links back to a library pattern. |
| Rendering | Diagrams are rendered with Mermaid in strict security mode; no user content is injected as raw HTML. |
| Browser hardening | Content Security Policy (`default-src 'self'`, `frame-ancestors 'self'`, `form-action 'self'`), HSTS, `X-Frame-Options`, `nosniff`, a strict referrer policy and a restrictive permissions policy. |
| Supply chain | CI runs type checks, unit tests, the engine evaluation, a production build and database migrations on every pull request; Dependabot keeps npm packages and GitHub Actions current. |
| Operations | The Docker image runs as a non-root user; Docker Compose binds Postgres to localhost only. |

## Known limitations

We'd rather you know these up front:

- **Integration credentials are stored unencrypted** in the database (masked in the UI and API only). Restrict
  database access and back-ups accordingly.
- **Rate limits are kept in memory**, so they reset on restart and aren't shared between several app instances.
- **Sessions are stateless JWTs**: they can't be revoked individually before they expire. Rotating
  `NEXTAUTH_SECRET` signs everyone out.
- **No two-step verification or single sign-on yet.**
- **The CSP allows inline scripts and styles**, which Next.js currently needs.

Contributions on any of these are very welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Hardening checklist for operators

- Set a strong `NEXTAUTH_SECRET` (`openssl rand -base64 32`) and keep `ALLOW_SELF_REGISTRATION=false` unless you want
  open sign-up.
- Serve ThreatScan over HTTPS only, and set `TRUSTED_PROXY_HOPS` to the number of reverse proxies in front of it.
- Change the default database password (`POSTGRES_PASSWORD`) and never expose Postgres to the internet.
- Use a webhook secret for every Git host integration, and give Git tokens read-only scopes.
- Run a single app instance, or put a shared rate limiter in front of several.
