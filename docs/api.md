# API

Base path: `/api/v1`

## Phase 1

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | API + DB health, active providers |
| GET | `/providers` | Active/available LLM & Image providers |
| GET | `/settings/runtime` | Env-driven runtime settings |

## Phase 2 — News

| Method | Path | Description |
|--------|------|-------------|
| GET | `/news` | List news |
| GET | `/news/:id` | News detail |
| POST | `/news` | Create news |
| PATCH | `/news/:id` | Update news |
| DELETE | `/news/:id` | Delete news |
| GET/POST/PATCH/DELETE | `/news-sources` | NewsSource CRUD |

## Phase 3 — Analysis

| Method | Path | Description |
|--------|------|-------------|
| POST | `/news/:id/analyze` | Run analysis (`{ force?: boolean }`) |
| GET | `/news/:id/analysis` | Latest successful (or newest) analysis |
| GET | `/news/:id/analysis/history` | All analysis versions |

## Phase 4 — Content

| Method | Path | Description |
|--------|------|-------------|
| POST | `/news/:newsId/contents/generate` | Plan+Write generate (`{ force?, contentType? }`) |
| GET | `/contents` | List contents (`newsId?`) |
| GET | `/contents/:id` | Content detail + slides + latest images |
| PATCH | `/contents/:id` | Edit caption/title/hashtags/cta/attribution |
| PATCH | `/contents/:id/slides/:slideId` | Edit slide fields |
| POST | `/contents/:id/regenerate` | Full Plan+Write regenerate |
| POST | `/contents/:id/regenerate-writing` | Writing only (reuse planJson) |
| GET | `/brand-guide` | Default brand guide |
| PUT | `/brand-guide/:id` | Update brand guide (text + visual fields) |

## Phase 5 — Images

| Method | Path | Description |
|--------|------|-------------|
| POST | `/contents/:id/images/generate` | Generate ORIGINAL+RENDERED for all slides (`{ force? }`) |
| POST | `/contents/:id/slides/:slideId/images/generate` | Regenerate one slide (`{ force? }`) |
| POST | `/contents/:id/images/render` | Re-render all slides (no AI) |
| POST | `/contents/:id/slides/:slideId/images/render` | Re-render one slide |
| GET | `/contents/:id/images` | List latest images for content |
| GET | `/assets/images/:contentId/:slideId/:filename` | Serve stored PNG |

## Phase 6 — News collection

| Method | Path | Description |
|--------|------|-------------|
| POST | `/news/collect` | Collect from all active RSS / NEWS_API sources |
| POST | `/news-sources/:id/collect` | Collect from one NewsSource |

See [news-collection](./news-collection.md).

## Manual Instagram publishing (approval-gated)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/publications` | List publications |
| GET | `/publications/:id` | Detail + audit |
| POST | `/contents/:contentId/publications` | Create DRAFT publication |
| POST | `/publications/:id/submit-review` | → READY_FOR_REVIEW |
| POST | `/publications/:id/approve` | → APPROVED (no Instagram API) |
| POST | `/publications/:id/reject` | → REJECTED |
| POST | `/publications/:id/publish` | Mock publish only if APPROVED |

See [instagram-publishing-policy](./instagram-publishing-policy.md).
