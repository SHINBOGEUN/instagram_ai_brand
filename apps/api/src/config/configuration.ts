export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  apiPort: parseInt(process.env.API_PORT ?? '3001', 10),
  databaseUrl: process.env.DATABASE_URL,
  llm: {
    provider: process.env.LLM_PROVIDER ?? 'openai',
    model: process.env.LLM_MODEL ?? 'gpt-4o-mini',
    openaiApiKey: process.env.OPENAI_API_KEY,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    googleApiKey: process.env.GOOGLE_AI_API_KEY,
    inputPricePer1M: parseFloat(process.env.LLM_INPUT_PRICE_PER_1M ?? '0.15'),
    outputPricePer1M: parseFloat(process.env.LLM_OUTPUT_PRICE_PER_1M ?? '0.60'),
  },
  analysis: {
    maxContentChars: parseInt(process.env.ANALYSIS_MAX_CONTENT_CHARS ?? '8000', 10),
  },
  content: {
    carouselMinSlides: parseInt(process.env.CONTENT_CAROUSEL_MIN_SLIDES ?? '3', 10),
    carouselMaxSlides: parseInt(process.env.CONTENT_CAROUSEL_MAX_SLIDES ?? '8', 10),
    carouselDefaultSlides: parseInt(
      process.env.CONTENT_CAROUSEL_DEFAULT_SLIDES ?? '5',
      10,
    ),
    hashtagMin: parseInt(process.env.CONTENT_HASHTAG_MIN ?? '5', 10),
    hashtagMax: parseInt(process.env.CONTENT_HASHTAG_MAX ?? '10', 10),
    generationMode: process.env.CONTENT_GENERATION_MODE ?? 'split',
  },
  image: {
    provider: process.env.IMAGE_PROVIDER ?? 'gemini',
    model: process.env.IMAGE_MODEL ?? 'gemini-3.1-flash-image',
    googleApiKey: process.env.GOOGLE_AI_API_KEY,
    openaiApiKey: process.env.OPENAI_API_KEY,
    fluxApiKey: process.env.FLUX_API_KEY,
    storageRoot: process.env.IMAGE_STORAGE_ROOT ?? 'storage/images',
    publicBaseUrl:
      process.env.IMAGE_PUBLIC_BASE_URL ??
      'http://localhost:3001/api/v1/assets',
    width: parseInt(process.env.IMAGE_WIDTH ?? '1080', 10),
    height: parseInt(process.env.IMAGE_HEIGHT ?? '1080', 10),
    pricePerImage: parseFloat(process.env.IMAGE_PRICE_PER_UNIT ?? '0.04'),
  },
  flags: {
    allowUnlicensedArticleImages:
      process.env.ALLOW_UNLICENSED_ARTICLE_IMAGES === 'true',
    autoPublishEnabled: process.env.AUTO_PUBLISH_ENABLED === 'true',
  },
});
