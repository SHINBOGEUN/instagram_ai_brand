# Cost

## Pricing config

Do not hardcode model prices in business services.

### LLM

```env
LLM_INPUT_PRICE_PER_1M=0.15
LLM_OUTPUT_PRICE_PER_1M=0.60
```

`AiUsageService.estimateLlmCost()` reads these values.

### Images (Phase 5)

```env
IMAGE_PRICE_PER_IMAGE=0.034
GEMINI_IMAGE_OUTPUT_PRICE_PER_1M=3.0
OPENAI_IMAGE_PRICE_PER_IMAGE=0.034
FLUX_IMAGE_PRICE_PER_IMAGE=0.04
```

Image cost logic:

1. If provider returns usage that maps to a known cost → store in `AIUsageLog.estimatedCost` with `metadata.costSource=provider_usage`.
2. Otherwise compute from env (`metadata.costSource=configured_price`).

Gemini default: `outputTokens × GEMINI_IMAGE_OUTPUT_PRICE_PER_1M / 1e6`.

Content aggregates image spend in `imageEstimatedCost` (sum of `AIUsageLog` for slide refs).

## AIUsageLog

Records provider, model, operation, tokens and/or `imageCount`, `estimatedCost`, `executionMs`, `refType`, `refId`, `metadata`.

Query image costs:

```text
refType = ContentSlide
refId   = slideId
operation = CONTENT_IMAGE_GENERATION
```

## Importance weights

`SystemSetting` key `importance.weights` (not hardcoded in score formula call sites).
