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
ANALYSIS_MAX_CONTENT_CHARS=8000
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

## Image

```env
IMAGE_PROVIDER=gemini
IMAGE_MODEL=gemini-2.0-flash-preview-image-generation
GOOGLE_AI_API_KEY=
IMAGE_PROVIDER=mock   # tests without API key
IMAGE_PRICE_PER_UNIT=0.04
```

Phase 5 pipeline:

1. `ImagePromptBuilder` — brand + slide visualDirection → background prompt
2. `ImageProviderFactory` — `gemini` (real fetch) or `mock` (tests)
3. `ImagePipelineService` — generate BACKGROUND per slide, versioned `ContentImage`
4. `ImageRenderService` — `@napi-rs/canvas` text overlay → RENDERED assets
5. `AIUsageLog` — image costs via `imageCount` + `IMAGE_PRICE_PER_UNIT` (no `imageUsageLogIds` on Content)
6. `regenerate-writing` resets `imagePipelineStatus=NOT_STARTED` and invalidates latest RENDERED images
