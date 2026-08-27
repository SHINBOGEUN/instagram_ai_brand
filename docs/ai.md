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
IMAGE_MODEL=gemini-3.1-flash-image
GOOGLE_AI_API_KEY=
```

> Legacy Imagen IDs were shut down. Use Gemini Image models. Do not implement image gen in Phase 4.
