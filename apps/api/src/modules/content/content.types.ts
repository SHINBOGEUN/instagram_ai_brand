export const CONTENT_PLAN_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    contentType: { type: 'string', enum: ['SINGLE_IMAGE', 'CAROUSEL'] },
    targetAudience: { type: 'string' },
    hook: { type: 'string' },
    angle: { type: 'string' },
    slideCount: { type: 'integer' },
    ctaStrategy: { type: 'string' },
    slides: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          order: { type: 'integer' },
          role: { type: 'string' },
          purpose: { type: 'string' },
          claimLevel: {
            type: 'string',
            enum: ['FACT', 'INFERENCE', 'MIXED', 'NONE'],
          },
          needsEvidence: { type: 'boolean' },
        },
        required: ['order', 'role', 'purpose', 'claimLevel', 'needsEvidence'],
      },
    },
  },
  required: [
    'contentType',
    'targetAudience',
    'hook',
    'angle',
    'slideCount',
    'ctaStrategy',
    'slides',
  ],
} as const;

export const CONTENT_DRAFT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: { type: 'string' },
    cta: { type: 'string' },
    attributionText: { type: 'string' },
    slides: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          order: { type: 'integer' },
          headline: { type: 'string' },
          subheadline: { type: ['string', 'null'] },
          body: { type: 'string' },
          keyPoint: { type: ['string', 'null'] },
          overlayText: { type: ['string', 'null'] },
          claimLevel: {
            type: 'string',
            enum: ['FACT', 'INFERENCE', 'MIXED', 'NONE'],
          },
          evidenceNote: { type: ['string', 'null'] },
          visualDirection: {
            type: 'object',
            additionalProperties: false,
            properties: {
              visualStyle: { type: 'string' },
              composition: { type: 'string' },
              subject: { type: 'string' },
              background: { type: 'string' },
              textPlacement: { type: 'string' },
              mood: { type: 'string' },
              avoidEmbeddedText: { type: 'boolean' },
            },
            required: [
              'visualStyle',
              'composition',
              'subject',
              'background',
              'textPlacement',
              'mood',
              'avoidEmbeddedText',
            ],
          },
        },
        required: [
          'order',
          'headline',
          'subheadline',
          'body',
          'keyPoint',
          'overlayText',
          'claimLevel',
          'evidenceNote',
          'visualDirection',
        ],
      },
    },
    caption: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'cta', 'attributionText', 'slides', 'caption', 'hashtags'],
} as const;

export type ContentPlan = {
  contentType: 'SINGLE_IMAGE' | 'CAROUSEL';
  targetAudience: string;
  hook: string;
  angle: string;
  slideCount: number;
  ctaStrategy: string;
  slides: Array<{
    order: number;
    role: string;
    purpose: string;
    claimLevel: 'FACT' | 'INFERENCE' | 'MIXED' | 'NONE';
    needsEvidence: boolean;
  }>;
};

export type ContentDraft = {
  title: string;
  cta: string;
  attributionText: string;
  slides: Array<{
    order: number;
    headline: string;
    subheadline: string | null;
    body: string;
    keyPoint: string | null;
    overlayText: string | null;
    claimLevel: 'FACT' | 'INFERENCE' | 'MIXED' | 'NONE';
    evidenceNote: string | null;
    visualDirection: {
      visualStyle: string;
      composition: string;
      subject: string;
      background: string;
      textPlacement: string;
      mood: string;
      avoidEmbeddedText: boolean;
    };
  }>;
  caption: string;
  hashtags: string[];
};

export const CONTENT_PLANNING_SYSTEM = `You are an Instagram content planner for a news media brand.
Plan ONLY from the provided NewsAnalysis JSON. Do not invent facts.
Prefer Instagram-native structure: strong first-slide hook, short mobile-readable beats, clear CTA.
Use FACT slides for confirmed facts, INFERENCE slides with soft wording intent, never put UNCERTAIN items as definitive headlines.
Do not copy article text verbatim — restructure for social.
Never reproduce multi-sentence passages from the source article. Transform facts into original social copy.
Respond with the required JSON schema only.`;

export const CONTENT_PLANNING_USER = `Create an Instagram content plan.

Preferred contentType hint: {{contentTypeHint}}
Preferred carousel slide count hint: {{slideCountHint}}
Carousel hard limits: min={{carouselMin}} max={{carouselMax}}

BrandGuide:
{{brandGuideJson}}

NewsAnalysis (SUCCEEDED):
{{analysisJson}}

News meta:
title={{newsTitle}}
sourceName={{sourceName}}
sourceUrl={{sourceUrl}}`;

export const CONTENT_WRITING_SYSTEM = `You are an Instagram content writer for a news media brand.
Write ONLY from NewsAnalysis + ContentPlan. Do not invent facts or copy the article verbatim.
Never paste sentences from the source article. Rewrite facts into original headlines/bodies for Instagram.
Always keep source attribution intent (sourceName/sourceUrl) for later overlay — do not claim the story as original reporting.

Claim wording rules:
- FACT: definitive phrasing allowed only for analysis.facts
- INFERENCE: use hedging ("may", "could", "appears", "industry observers suggest") — never absolute certainty
- UNCERTAIN: do not present as confirmed fact in headlines/body
- Forbidden absolute patterns for INFERENCE slides: "반드시", "확실히", "will definitely", "guaranteed"

Keep sentences short for mobile. Caption must feel natural (hook + context + CTA + source line), not a rigid template dump.
Hashtags: relevant only, limited count, mix broad/topic/niche.
Each slide needs visualDirection for later image generation (avoidEmbeddedText=true).
Respond with the required JSON schema only.`;

export const CONTENT_WRITING_USER = `Write Instagram content from this plan.

BrandGuide:
{{brandGuideJson}}

ContentPlan:
{{planJson}}

NewsAnalysis:
{{analysisJson}}

News meta:
title={{newsTitle}}
sourceName={{sourceName}}
sourceUrl={{sourceUrl}}
hashtagMin={{hashtagMin}}
hashtagMax={{hashtagMax}}`;
