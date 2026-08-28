# AI & Image Providers

## LLM

```text
LlmProvider
 ├── OpenAiProvider      (MVP implemented)
 ├── GeminiProvider      (stub)
 └── ClaudeProvider      (stub)
```

Config:

```env
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o-mini
OPENAI_API_KEY=
LLM_INPUT_PRICE_PER_1M=0.15
LLM_OUTPUT_PRICE_PER_1M=0.60
```

## Phase 3 News Analysis

- Single OpenAI call returns analysis + importance dimensions.
- PromptTemplate keys: `NEWS_ANALYSIS` (active), `NEWS_IMPORTANCE` (reserved).
- Structured Outputs (`json_schema` + `strict: true`) + app-level validation.
- `contentFingerprint` = sha256 of:
  `title | description | content | sourceId | sourceUrl | publishedAt`
- Reuse skip when fingerprint + model + prompt version match (unless `force=true`).
- Failed runs keep previous SUCCEEDED `isLatest`.

## Phase 4 Content Generation

- Option A (split): `CONTENT_PLANNING` (1 call) + `CONTENT_WRITING` (1 call)
- `CONTENT_GENERATION_MODE=split` (combined reserved for later cost savings)
- Carousel slides: env `CONTENT_CAROUSEL_MIN/MAX/DEFAULT` (3–8, default 5)
- Separate PromptTemplates + services; AIUsageLog per Planner and Writer
- Provider/model from env (`LLM_PROVIDER` / `LLM_MODEL`); pricing from env for cost logs
- Reconstruct from NewsAnalysis (FACT/INFERENCE/UNCERTAIN); no raw article copy

## Phase 5 Image Generation & Rendering

Pipeline:

```text
ContentSlide.visualDirection
  → ImagePromptBuilder (no headline/body/caption in prompt)
  → ImageProvider (Gemini MVP)
  → ORIGINAL PNG (storage)
  → ImageRenderService (@napi-rs/canvas + BrandGuide + slide text)
  → RENDERED PNG
```

### Image providers

```text
ImageProvider
 ├── GeminiImageProvider   (MVP — generateContent + IMAGE modality)
 ├── OpenAiImageProvider   (stub)
 ├── FluxImageProvider     (stub)
 └── MockImageProvider     (tests — IMAGE_PROVIDER=mock)
```

Config:

```env
IMAGE_PROVIDER=gemini
IMAGE_MODEL=gemini-3.1-flash-image
GOOGLE_AI_API_KEY=
IMAGE_OUTPUT_WIDTH=1080
IMAGE_OUTPUT_HEIGHT=1080
IMAGE_GENERATION_CONCURRENCY=2
STORAGE_ROOT=./storage
STORAGE_PUBLIC_BASE_URL=http://localhost:3001/api/v1/assets
```

> Do not use retired Imagen 3 model IDs. Default MVP model: `gemini-3.1-flash-image` (GA).

### Prompt rules

- AI generates background/visual only (`avoidEmbeddedText=true` required).
- Text, attribution, layout → `ImageRenderService`.

### Usage & cost

- Image operations log to `AIUsageLog` with `refType=ContentSlide`, `refId=slideId`, `operation=CONTENT_IMAGE_GENERATION`.
- No `imageUsageLogIds` on Content — query `AIUsageLog` for costs.
- Provider usage metadata preferred; env pricing as fallback (`metadata.costSource`).

### Regenerate-writing

- `regenerate-writing` invalidates latest RENDERED images (`isLatest=false`) and sets `imagePipelineStatus=NOT_STARTED`.
- ORIGINAL images are preserved for audit.

### Testing without Gemini

Set `IMAGE_PROVIDER=mock` for local pipeline tests without API key.
