#!/bin/sh
# Wait for Postgres, sync the schema, seed, bootstrap the first admin, start Next.
set -e

if [ -z "$AUTH_SECRET" ]; then
  echo "[entrypoint] ERROR: AUTH_SECRET is not set. Set it in .env (e.g. openssl rand -base64 32)." >&2
  exit 1
fi

echo "[entrypoint] syncing schema (waits for db)..."
until npx prisma db push --skip-generate; do
  echo "[entrypoint] database not ready — retrying in 2s..."
  sleep 2
done

echo "[entrypoint] seeding departments (idempotent)..."
npx tsx prisma/seed.ts

# Creates the first ADMIN only when the User table is empty.
echo "[entrypoint] bootstrapping first admin (only if no users exist)..."
npx tsx scripts/bootstrap-admin.ts

echo "[entrypoint] starting Next.js on :${PORT:-3000}..."
exec npm run start -- -p "${PORT:-3000}"
