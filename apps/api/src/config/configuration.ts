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
    /** Hard cap for LLM-facing news summary (never full article) */
    maxLlmSummaryChars: parseInt(
      process.env.ANALYSIS_MAX_LLM_SUMMARY_CHARS ?? '800',
      10,
    ),
  },
  news: {
    /** When true, hourly cron collects from active RSS/NEWS_API sources */
    autoCollectEnabled: process.env.NEWS_AUTO_COLLECT_ENABLED === 'true',
    collectTimeoutMs: parseInt(process.env.NEWS_COLLECT_TIMEOUT_MS ?? '30000', 10),
    collectMaxItemsPerSource: parseInt(
      process.env.NEWS_COLLECT_MAX_ITEMS_PER_SOURCE ?? '10',
      10,
    ),
    /** Skip items older than N days (0 = disable age filter) */
    collectMaxAgeDays: parseInt(process.env.NEWS_COLLECT_MAX_AGE_DAYS ?? '14', 10),
    userAgent:
      process.env.NEWS_COLLECT_USER_AGENT ??
      'instagram-ai-brand-news-collector/1.0 (+https://localhost)',
    newsApiKey: process.env.NEWS_API_KEY,
    newsApiBaseUrl: process.env.NEWS_API_BASE_URL ?? 'https://newsapi.org/v2',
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
    openaiImageModel: process.env.OPENAI_IMAGE_MODEL ?? 'gpt-image-1.5',
    openaiImageQuality: process.env.OPENAI_IMAGE_QUALITY ?? 'medium',
    // Official BFL endpoint id (reproducible FLUX.2 [pro]). Preview: flux-2-pro-preview
    // Docs: https://docs.bfl.ai/quick_start/generating_images
    fluxImageModel: process.env.FLUX_IMAGE_MODEL ?? 'flux-2-pro',
    fluxApiBaseUrl: process.env.FLUX_API_BASE_URL ?? 'https://api.bfl.ai',
    fluxImageWidth: process.env.FLUX_IMAGE_WIDTH
      ? parseInt(process.env.FLUX_IMAGE_WIDTH, 10)
      : undefined,
    fluxImageHeight: process.env.FLUX_IMAGE_HEIGHT
      ? parseInt(process.env.FLUX_IMAGE_HEIGHT, 10)
      : undefined,
    outputWidth: parseInt(process.env.IMAGE_OUTPUT_WIDTH ?? '1080', 10),
    outputHeight: parseInt(process.env.IMAGE_OUTPUT_HEIGHT ?? '1080', 10),
    generationConcurrency: parseInt(
      process.env.IMAGE_GENERATION_CONCURRENCY ?? '2',
      10,
    ),
    requestTimeoutMs: parseInt(process.env.IMAGE_REQUEST_TIMEOUT_MS ?? '120000', 10),
    maxImageBytes: parseInt(process.env.IMAGE_MAX_BYTES ?? '20971520', 10),
    pricePerImage: parseFloat(process.env.IMAGE_PRICE_PER_IMAGE ?? '0.034'),
    geminiImageOutputPricePer1M: parseFloat(
      process.env.GEMINI_IMAGE_OUTPUT_PRICE_PER_1M ?? '3.0',
    ),
    openaiImagePricePerImage: parseFloat(
      process.env.OPENAI_IMAGE_PRICE_PER_IMAGE ?? '0.034',
    ),
    // Official BFL pricing (docs.bfl.ai/quick_start/pricing): FLUX.2 [pro] T2I from $0.03 / ~1MP
    fluxImagePricePerImage: parseFloat(
      process.env.FLUX_IMAGE_PRICE_PER_IMAGE ?? '0.03',
    ),
    // 0 = no retry (smoke). Default 1 = one retry on transient errors only.
    fluxMaxRetries: parseInt(process.env.FLUX_MAX_RETRIES ?? '1', 10),
    fontPath: process.env.IMAGE_FONT_PATH,
    /** Optional on-image disclaimer (ops transparency — not a legal determination). Default ON. */
    showAiGeneratedLabel: process.env.IMAGE_SHOW_AI_GENERATED_LABEL !== 'false',
    aiGeneratedLabelText:
      process.env.IMAGE_AI_GENERATED_LABEL_TEXT ?? 'AI 생성 이미지',
  },
  storage: {
    /** local (default) | s3 (S3-compatible / R2 public objects) */
    driver: (process.env.STORAGE_DRIVER ?? 'local').toLowerCase(),
    root: process.env.STORAGE_ROOT ?? './storage',
    publicBaseUrl:
      process.env.STORAGE_PUBLIC_BASE_URL ??
      'http://localhost:3001/api/v1/assets',
    /** Signed IG media URL lifetime */
    publishUrlTtlSeconds: parseInt(
      process.env.STORAGE_PUBLISH_URL_TTL_SECONDS ?? '3600',
      10,
    ),
    signingSecret: process.env.STORAGE_SIGNING_SECRET,
    /** Production should require https:// for Instagram image_url */
    requireHttpsPublicUrl:
      process.env.STORAGE_REQUIRE_HTTPS === 'true' ||
      process.env.NODE_ENV === 'production',
    s3: {
      endpoint: process.env.S3_ENDPOINT,
      bucket: process.env.S3_BUCKET,
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL,
    },
  },
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY,
  admin: {
    basicUser: process.env.ADMIN_BASIC_USER ?? 'admin',
    basicPassword: process.env.ADMIN_BASIC_PASSWORD ?? '',
    /** Force auth even in development when true */
    requireAuth: process.env.ADMIN_REQUIRE_AUTH === 'true',
  },
  instagram: {
    /** mock (default) | graph */
    publisher: (process.env.INSTAGRAM_PUBLISHER ?? 'mock').toLowerCase(),
    /**
     * Second gate for real Meta calls. Even with INSTAGRAM_PUBLISHER=graph,
     * media_publish is refused unless this is explicitly true.
     * Operator must set after Preflight + human approval.
     */
    allowRealPublish: process.env.INSTAGRAM_ALLOW_REAL_PUBLISH === 'true',
    accessToken: process.env.INSTAGRAM_ACCESS_TOKEN,
    businessAccountId: process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID,
    appId: process.env.INSTAGRAM_APP_ID,
    appSecret: process.env.INSTAGRAM_APP_SECRET,
    graphApiVersion: process.env.INSTAGRAM_GRAPH_API_VERSION ?? 'v21.0',
    graphBaseUrl:
      process.env.INSTAGRAM_GRAPH_BASE_URL ?? 'https://graph.facebook.com',
    containerPollIntervalMs: parseInt(
      process.env.INSTAGRAM_CONTAINER_POLL_INTERVAL_MS ?? '2000',
      10,
    ),
    containerPollMaxAttempts: parseInt(
      process.env.INSTAGRAM_CONTAINER_POLL_MAX_ATTEMPTS ?? '20',
      10,
    ),
    /** Short-lived confirmation token TTL after Preflight PASS */
    previewAccountName: process.env.INSTAGRAM_PREVIEW_ACCOUNT_NAME ?? 'Your Instagram',
    confirmationTtlSeconds: parseInt(
      process.env.INSTAGRAM_CONFIRMATION_TTL_SECONDS ?? '600',
      10,
    ),
  },
  flags: {
    allowUnlicensedArticleImages:
      process.env.ALLOW_UNLICENSED_ARTICLE_IMAGES === 'true',
    /**
     * HARD OFF: Instagram auto-publish is never enabled.
     * Env AUTO_PUBLISH_ENABLED is ignored — publish requires manual admin approve + publish.
     */
    autoPublishEnabled: false,
  },
});
