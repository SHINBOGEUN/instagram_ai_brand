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
| POST | `/news/:newsId/contents/generate` | Plan+Write generate (`{ force?, brandGuideId?, contentType? }`) |
| GET | `/contents` | List contents (`newsId?`) |
| GET | `/contents/:id` | Content detail + slides |
| PATCH | `/contents/:id` | Edit caption/title/hashtags/cta/attribution |
| PATCH | `/contents/:id/slides/:slideId` | Edit slide fields |
| POST | `/contents/:id/regenerate` | Full Plan+Write regenerate |
| POST | `/contents/:id/regenerate-writing` | Writing only (reuse planJson) |
| GET | `/brand-guide` | Default / list brand guides |
| PUT | `/brand-guide/:id` | Update brand guide |

## Phase 5 — Images

| Method | Path | Description |
|--------|------|-------------|
| POST | `/contents/:id/images/generate` | Generate BACKGROUND images for all slides |
| POST | `/contents/:id/slides/:slideId/images/regenerate` | Regenerate one slide background |
| POST | `/contents/:id/images/render` | Render text overlays (RENDERED role) |
| GET | `/contents/:id/images` | List latest images for content |
| GET | `/assets/:contentId/*` | Serve stored image files |
