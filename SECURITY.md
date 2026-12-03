# Security policy

ThreatScan is a security tool, and we take vulnerabilities in it seriously.

## Reporting a vulnerability

**Please don't open a public issue.** Report privately through GitHub:
**Security → Report a vulnerability** on this repository
([private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)).

Include what you can of:

- the affected version or commit, and how ThreatScan was deployed
- steps to reproduce, or a proof of concept
- the impact you expect (data exposure, privilege escalation, etc.)

We aim to acknowledge reports within 5 working days and to agree a fix and
disclosure timeline with you. We'll credit you in the advisory unless you ask
us not to.

## Supported versions

Security fixes go into `main`. There are no long-term release branches yet.

## Scope

In scope: the ThreatScan application code in this repository (API routes,
authentication and access control, webhooks, integrations, the analysis engine
and the Docker setup).

Out of scope: vulnerabilities in third-party services ThreatScan connects to
(AI providers, Git hosts, Jira, Slack), and findings that need an already
compromised admin account or server.

## Hardening notes for operators

- Set a strong `NEXTAUTH_SECRET` and keep `ALLOW_SELF_REGISTRATION=false` unless you want open sign-up.
- Set `TRUSTED_PROXY_HOPS` to the number of reverse proxies in front of the app.
- Change the default database password (`POSTGRES_PASSWORD`) outside local development.
- Use a webhook secret for every Git host integration.
- Integration credentials are stored in the database; restrict database access accordingly.
