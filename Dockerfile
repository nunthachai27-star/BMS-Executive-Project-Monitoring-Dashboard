# BMS Executive Project Monitoring Dashboard — Next.js + Prisma image.
# Full node_modules is kept (not standalone) so the Prisma CLI + tsx are
# available at container start for `prisma db push`, seeding and user scripts.
FROM node:20-bookworm-slim AS build
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# `npm run build` runs `prebuild` (copies docs/templates/*.md into public/templates/)
RUN npx prisma generate && npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
# Whole /app: includes docs/PROGRESS-FORMAT.md (read by /format at request time)
COPY --from=build /app ./
RUN chmod +x ./docker-entrypoint.sh
EXPOSE 3000
CMD ["./docker-entrypoint.sh"]
