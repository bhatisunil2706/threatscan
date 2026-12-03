#!/usr/bin/env bash
# ThreatScan local setup: checks prerequisites, creates .env, starts PostgreSQL,
# installs dependencies, applies migrations and (optionally) loads demo data.
#
#   ./setup.sh            # full setup
#   ./setup.sh --demo     # also load demo projects after you've registered
#   POSTGRES_PORT=5433 ./setup.sh   # if a local Postgres already uses 5432
set -euo pipefail

PORT="${POSTGRES_PORT:-5432}"
ok()   { printf "\033[32m✔\033[0m %s\n" "$1"; }
warn() { printf "\033[33m!\033[0m %s\n" "$1"; }
fail() { printf "\033[31m✘\033[0m %s\n" "$1"; exit 1; }

echo "ThreatScan setup"
echo

# ── Node.js: Prisma 7 supports 20.19+, 22.12+ and 24+ (not odd releases like 23) ──
command -v node >/dev/null || fail "Node.js not found. Install Node 22 LTS (https://nodejs.org or 'brew install node@22')."
NODE_V="$(node -p 'process.versions.node')"
node -e '
  const [maj, min] = process.versions.node.split(".").map(Number);
  const ok = (maj === 20 && min >= 19) || (maj === 22 && min >= 12) || maj >= 24 && maj % 2 === 0;
  process.exit(ok ? 0 : 1)
' || fail "Node $NODE_V is not supported by Prisma. Use Node 22 LTS (see .nvmrc)."
ok "Node $NODE_V"

# ── Docker ──
command -v docker >/dev/null || fail "Docker not found. Install Docker Desktop: https://www.docker.com/products/docker-desktop"
docker info >/dev/null 2>&1 || fail "Docker is not running. Start Docker Desktop and run this again."
ok "Docker is running"

# ── .env ──
if [ ! -f .env ]; then
  cp .env.example .env
  SECRET="$(openssl rand -base64 32)"
  # portable in-place edit (macOS and Linux)
  sed -i.bak "s|generate-a-secure-random-secret-here|${SECRET}|" .env && rm -f .env.bak
  if [ "$PORT" != "5432" ]; then
    sed -i.bak "s|@localhost:5432/|@localhost:${PORT}/|" .env && rm -f .env.bak
  fi
  ok "Created .env with a random NEXTAUTH_SECRET"
else
  ok ".env already exists (left unchanged)"
fi

# ── PostgreSQL ──
if lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 && ! docker compose ps --status running postgres 2>/dev/null | grep -q postgres; then
  warn "Something else is listening on port $PORT. Re-run with POSTGRES_PORT=5433 ./setup.sh (and use that port in .env)."
fi
POSTGRES_PORT="$PORT" docker compose up postgres -d
printf "  waiting for PostgreSQL"
until docker compose exec -T postgres pg_isready >/dev/null 2>&1; do printf "."; sleep 1; done
echo
ok "PostgreSQL is ready on localhost:$PORT"

# ── Dependencies and database ──
npm install
ok "Dependencies installed"
npx prisma migrate deploy
ok "Database migrated"

if [ "${1:-}" = "--demo" ]; then
  npm run seed:demo
fi

echo
echo "Next:"
echo "  npm run dev                 # then open http://localhost:3000"
echo "  Register — the first account becomes Admin."
echo "  npm run seed:demo           # optional: demo projects (after registering)"
