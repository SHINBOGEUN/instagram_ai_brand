# Architecture (Phase 5)

## Overview

```text
Next.js Admin  --REST-->  NestJS API  --Prisma-->  PostgreSQL
                               |
                               +-- LlmProviderFactory (openai default)
                               +-- ImageProviderFactory (gemini | mock)
                               +-- ImagePipelineService → StorageService
                               +-- ImageRenderService (@napi-rs/canvas)
```

## Principles

- Provider abstraction first, concrete implementations as needed
- Model names and secrets from env/config only
- MVP features added phase-by-phase (no AI/IG publish in Phase 1)
- Human review gate before Instagram publish (later phases)

## Apps

| App | Role |
|-----|------|
| `apps/api` | REST API, Prisma, AI/Image provider adapters |
| `apps/web` | Admin dashboard shell |

## Phase 1 scope

- Project structure
- Docker Compose (db / api / web)
- Health + runtime settings + providers endpoints
- Prisma schema foundation
- Admin navigation shell
