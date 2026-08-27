# Deployment

## Docker Compose (full stack)

Build context is the **monorepo root**. App Dockerfiles expect the root `package-lock.json`.

```bash
cp .env.example .env
docker compose up -d --build
```

Services:

- `db` — PostgreSQL 16
- `api` — NestJS (runs `prisma migrate deploy` on start)
- `web` — Next.js

Default image model: `gemini-3.1-flash-image` (Imagen models are retired).

## Dev DB only

```bash
docker compose -f docker-compose.dev.yml up -d
```

Then run API/Web on the host with npm.
