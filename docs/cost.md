# Cost

## Pricing config

Do not hardcode model prices in business services.
Use env:

```env
LLM_INPUT_PRICE_PER_1M=0.15
LLM_OUTPUT_PRICE_PER_1M=0.60
```

`AiUsageService.estimateCost()` reads these values for LLM.
`AiUsageService.estimateImageCost()` uses `IMAGE_PRICE_PER_UNIT` per image.

## AIUsageLog

Records provider, model, operation, input/output/total tokens, estimatedCost, executionMs, refs.

## Importance weights

`SystemSetting` key `importance.weights` (not hardcoded in score formula call sites).
