# Security policy

## Reporting a vulnerability

Please report (suspected) security vulnerabilities privately through
**[GitHub's private reporting](https://github.com/bhatisunil2706/threatscan/security/advisories/new)**, not in a
public issue. You will receive a response within 48 hours. If the issue is confirmed, a patch will be released as
soon as possible, depending on complexity.

## Supported versions

Only the latest release receives security fixes. Watch the repository's releases to hear about them.

## How ThreatScan protects your data

The full security design and threat model is in [docs/security.md](docs/security.md).

| Area | Control |
| --- | --- |
| Access control | Five roles (Admin, Policy Manager, Security Champion, Developer, Read Only) are checked on every API route; Read Only accounts can't change projects, threat models, threats or integrations. Each user also has a project scope (whole organisation, own projects, or a custom list), checked on every project and threat-model request; only Admins bypass it. |
| Accounts | bcrypt password hashes (cost 12). Sign-up closes once the first Admin exists unless `ALLOW_SELF_REGISTRATION=true`. Accounts created by an Admin must change their temporary password before any other page or API will answer. |
| Sign-in and abuse | Rate limits on sign-in (10 attempts per 15 minutes per email), registration (10 per hour per IP), password changes, and every AI, scan, import and upload endpoint. Client IPs are read from proxy headers only for the number of hops set in `TRUSTED_PROXY_HOPS`. |
| Sessions | Signed JWT sessions (NextAuth) in HttpOnly cookies, signed with `NEXTAUTH_SECRET`. |
| Webhooks | GitHub and Bitbucket payloads are verified with HMAC-SHA256 signatures, GitLab with its secret token, all compared in constant time. Requests are refused when the signature is wrong or no secret is configured. |
| Secrets | Organisation-wide integrations are visible only to Admins. AI keys, Git tokens, Bitbucket app passwords, webhook secrets, Jira tokens and SSO client secrets are masked in every API response; a masked value sent back keeps the stored one. |
| Outbound requests | Jira, Slack and Git host URLs must be HTTPS and must not point at private, loopback, link-local or cloud-metadata addresses (SSRF protection). AI model server URLs may be private, because Ollama usually runs locally, but cloud-metadata addresses are refused. |
| AI analysis | AI is optional: library mode needs no model. Threats come from the built-in library; the model can reject them and add at most six of its own, each tied to an element of the diagram. Every response must match a strict schema and is validated (one retry) before anything is stored. Analysis sends form answers and the diagram, and PR checks send file paths and detected signals, not the diff. Only repository diagrams send selected file contents (see "What is sent to the model" under Docs → AI Configuration). |
| Rendering | Mermaid diagrams render in strict security mode, which sanitises the SVG; React's raw-HTML escape hatch (`dangerouslySetInnerHTML`) is not used anywhere. CSV exports neutralise formula injection. |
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
- **Slack webhook URLs are not masked.** They are shown in full to whoever can manage that integration (Admins for
  organisation-wide Slack; project owners, Admins and Policy Managers for project Slack).
- **Read Only accounts can still create, edit and delete architecture diagrams** (Diagrams pages), including
  AI-generated ones.
- **No two-step verification or single sign-on yet.** SSO settings can be saved, but sign-in uses passwords only.
- **The CSP allows inline scripts and styles**, which Next.js currently needs.

Contributions on any of these are very welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Hardening checklist for operators

- Set a strong `NEXTAUTH_SECRET` (`openssl rand -base64 32`) and keep `ALLOW_SELF_REGISTRATION=false` unless you want
  open sign-up.
- Serve ThreatScan over HTTPS only, and set `TRUSTED_PROXY_HOPS` to the number of reverse proxies in front of it.
- Change the default database password (`POSTGRES_PASSWORD`) and never expose Postgres to the internet.
- Use a webhook secret for every Git host integration, and give Git tokens read access to code plus permission to
  comment on pull requests (for PR checks), nothing more.
- Run a single app instance, or put a shared rate limiter in front of several.
