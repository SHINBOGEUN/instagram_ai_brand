# Content Generation (Phase 4)

## Flow

NewsAnalysis (latest SUCCEEDED) + BrandGuide
→ CONTENT_PLANNING (1 LLM call)
→ CONTENT_WRITING (1 LLM call)
→ Content + ContentSlide

Mode env: `CONTENT_GENERATION_MODE=split` (combined reserved for later).

## Carousel limits (env)

```env
CONTENT_CAROUSEL_MIN_SLIDES=3
CONTENT_CAROUSEL_MAX_SLIDES=8
CONTENT_CAROUSEL_DEFAULT_SLIDES=5
CONTENT_HASHTAG_MIN=5
CONTENT_HASHTAG_MAX=10
```

## Fingerprint

`newsAnalysisId|brandGuideId|contentType|planPrompt|writePrompt|model`
