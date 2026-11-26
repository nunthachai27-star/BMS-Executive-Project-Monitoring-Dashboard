#!/bin/sh
# Wait for Postgres, sync the schema, seed, bootstrap the first admin, start Next.
set -e

case "$AUTH_SECRET" in
  "" | change-me*)
    echo "[entrypoint] ERROR: AUTH_SECRET is not set or is a placeholder (change-me...). Generate one with: openssl rand -base64 32" >&2
    exit 1 ;;
esac
if [ "${#AUTH_SECRET}" -lt 32 ]; then
  echo "[entrypoint] ERROR: AUTH_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32" >&2
  exit 1
fi

echo "[entrypoint] waiting for database..."
tries=0
until echo 'SELECT 1' | npx prisma db execute --stdin --schema prisma/schema.prisma >/dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 30 ]; then
    echo "[entrypoint] ERROR: database not reachable after 30 tries (60s)." >&2
    exit 1
  fi
  sleep 2
done

echo "[entrypoint] syncing schema..."
if ! npx prisma db push --skip-generate; then
  echo "[entrypoint] ERROR: schema push failed — destructive change? create a baseline migration, see README (section: Moving to prisma migrate)." >&2
  exit 1
fi

echo "[entrypoint] seeding departments (idempotent)..."
npx tsx prisma/seed.ts

# Creates the first ADMIN only when the User table is empty.
echo "[entrypoint] bootstrapping first admin (only if no users exist)..."
npx tsx scripts/bootstrap-admin.ts

echo "[entrypoint] starting Next.js on :${PORT:-3000}..."
exec npm run start -- -p "${PORT:-3000}"
