# Architecture (Phase 6)

## Overview

```text
Next.js Admin  --REST-->  NestJS API  --Prisma-->  PostgreSQL
                               |
                               +-- NewsCollectService
                               |     +-- RssFeedCollector (real RSS/Atom)
                               |     +-- NewsApiCollector (optional NewsAPI.org)
                               +-- LlmProviderFactory (openai default)
                               +-- ImageProviderFactory (gemini/flux/mock)
                               +-- StorageService (./storage MVP)
                               +-- ImageRenderService (canvas text overlay)
```

## Principles

- Provider abstraction first, concrete implementations as needed
- Model names and secrets from env/config only
- MVP features added phase-by-phase
- Human review gate before Instagram publish (later phases)
- AI generates ORIGINAL visuals; app renders text/layout to RENDERED assets
- News ingest prefers licensed/public feeds (RSS / NewsAPI), not HTML scraping

## Apps

| App | Role |
|-----|------|
| `apps/api` | REST API, Prisma, AI/Image providers, news collect, image storage |
| `apps/web` | Admin dashboard, Brand Guide, content/image preview, news sources |

## Phase 5 scope

- Gemini/FLUX image generation (ORIGINAL per slide)
- Application-side rendering (RENDERED)
- ContentImage versioning (`isLatest`, partial unique index per slide+role)
- `imagePipelineStatus` on Content (NOT_STARTED … READY/PARTIAL/FAILED)
- Brand Guide minimal admin UI
- Instagram feed mock preview (no IG API)

## Phase 6 scope

- `NewsSource.type`: `MANUAL` | `RSS` | `NEWS_API`
- Real feed fetch → `News` insert (dedupe by `sourceUrl`)
- On-demand collect APIs + optional hourly cron (`NEWS_AUTO_COLLECT_ENABLED`)
- Admin UI: add RSS/NewsAPI sources and trigger collect
