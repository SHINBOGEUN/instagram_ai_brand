# Database

## Phase 3 NewsAnalysis

- 1 News : N NewsAnalysis (versioned)
- `isLatest` only flips on SUCCEEDED
- FAILED keeps previous SUCCEEDED latest
- Fields for Phase 4 reuse: summary, event, keyFacts, facts, inferences, uncertainties, affectedEntities, whyItMatters, background, impact, keywords, importanceScore, scoreBreakdown

## contentFingerprint (analysis)

sha256 of:
`title | description | content | sourceId | sourceUrl | publishedAt`

## Phase 4 Content + BrandGuide

- 1 NewsAnalysis : N Content (versioned; `isLatest` on GENERATED success)
- ContentSlide: order, role, claimLevel (FACT/INFERENCE/MIXED/NONE), visualDirection, evidenceNote
- BrandGuide extended fields (no separate table): preferredExpressions, emojiPolicy, hashtagPolicy, ctaStyle, contentRules, isDefault
- generationFingerprint:
  `newsAnalysisId|brandGuideId|contentType|planPrompt|writePrompt|model`

## Phase 5 ContentImage

- `ImageAssetRole`: BACKGROUND | RENDERED
- `ImagePipelineStatus` on Content: NOT_STARTED → GENERATING → GENERATED → RENDERING → RENDERED
- ContentImage versioned per `(contentId, slideId, role)` with `isLatest`
- Image costs tracked in `AIUsageLog` (`operation=IMAGE_GENERATION`, `imageCount`)
