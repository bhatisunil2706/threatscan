# Contributing to ThreatScan

Thanks for helping! Bug reports, threat-library improvements, docs and code are
all welcome.

## Ways to contribute

- **Report a bug or ask for a feature** with the issue templates.
- **Improve the threat library**: better patterns, references or mitigations
  are among the most valuable contributions (see below).
- **Add a golden threat model** to `scripts/eval/` for a kind of system we don't cover.
- **Fix an issue** labelled `good first issue` or `help wanted`.

Security vulnerabilities go through [SECURITY.md](SECURITY.md), not issues.

## Development setup

Requirements: Node.js 22 LTS (see `.nvmrc`; Prisma 7 doesn't support odd
releases such as 23), Docker, and npm.

```bash
./setup.sh                  # .env, PostgreSQL, npm install, migrations
npm run dev                 # http://localhost:3000 — register; first account is Admin
npm run seed:demo           # optional demo projects
```

See [SETUP_GUIDE.md](SETUP_GUIDE.md) for the manual steps and troubleshooting.

## Before you open a pull request

```bash
npm run typecheck
npm test                    # unit tests
npm run eval                # golden threat models (library mode, no AI needed)
npm run lint
npm run build
```

CI runs the same checks plus migrations and the demo seed against PostgreSQL.

## Guidelines

- **Keep pull requests focused.** One change per PR, with a description of what
  and why, and screenshots for UI changes (light and dark mode).
- **Access control:** every route that takes a project, threat model or threat
  id must check `canAccessProject` (see `src/lib/auth/rbac.ts`).
- **Database changes** need a migration in `prisma/migrations/`. Never edit a
  migration that has already been merged; add a new one. Migrations must apply
  to an empty database (CI checks this).
- **Colours** come from `src/lib/ui/palette.ts` and the tokens in
  `src/app/globals.css` (see [docs/design/colors.md](docs/design/colors.md)).
- **No secrets** in code, fixtures or tests.

## Threat-library contributions

Patterns live in `src/lib/analysis/library/` (`stride.ts`, `privacy.ts`, `ai.ts`).

- **Pattern ids are permanent.** They are part of every threat's fingerprint;
  renaming one makes existing threats look new. Add a new id instead.
- **References must be accurate.** Only cite CWE, CAPEC, OWASP or MITRE ATLAS
  ids you have checked against the source. If unsure, leave the list empty.
- **Applicability should be specific.** Use `kinds`, `anyTags` and `when` so the
  pattern fires where it applies and nowhere else; add or extend a golden model
  in `scripts/eval/` showing it (and a `mustNot` case where it shouldn't fire).
- **Mitigations should be actionable**: what to change, not "be careful".
- Compliance mappings live in `src/lib/analysis/compliance.ts`.

## Licence

By contributing, you agree that your contributions are licensed under the
[Apache License 2.0](LICENSE), as described in section 5 of the licence.
