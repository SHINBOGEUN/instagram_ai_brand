export const NEWS_ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    summary: { type: 'string' },
    event: { type: 'string' },
    keyFacts: {
      type: 'array',
      items: { type: 'string' },
    },
    facts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string' },
          evidence: { type: ['string', 'null'] },
        },
        required: ['text', 'evidence'],
      },
    },
    inferences: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string' },
          basis: { type: ['string', 'null'] },
        },
        required: ['text', 'basis'],
      },
    },
    uncertainties: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string' },
          reason: { type: ['string', 'null'] },
        },
        required: ['text', 'reason'],
      },
    },
    affectedEntities: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          type: { type: 'string' },
          role: { type: ['string', 'null'] },
        },
        required: ['name', 'type', 'role'],
      },
    },
    whyItMatters: { type: 'string' },
    background: { type: ['string', 'null'] },
    impact: {
      type: 'array',
      items: { type: 'string' },
    },
    keywords: {
      type: 'array',
      items: { type: 'string' },
    },
    importance: {
      type: 'object',
      additionalProperties: false,
      properties: {
        publicInterest: { type: 'integer', minimum: 1, maximum: 10 },
        impact: { type: 'integer', minimum: 1, maximum: 10 },
        novelty: { type: 'integer', minimum: 1, maximum: 10 },
        discussionPotential: { type: 'integer', minimum: 1, maximum: 10 },
        relevance: { type: 'integer', minimum: 1, maximum: 10 },
        sourceReliability: { type: 'integer', minimum: 1, maximum: 10 },
      },
      required: [
        'publicInterest',
        'impact',
        'novelty',
        'discussionPotential',
        'relevance',
        'sourceReliability',
      ],
    },
  },
  required: [
    'summary',
    'event',
    'keyFacts',
    'facts',
    'inferences',
    'uncertainties',
    'affectedEntities',
    'whyItMatters',
    'background',
    'impact',
    'keywords',
    'importance',
  ],
} as const;

export type AnalysisClaim = {
  text: string;
  evidence?: string | null;
  basis?: string | null;
  reason?: string | null;
};

export type AnalysisEntity = {
  name: string;
  type: string;
  role?: string | null;
};

export type ImportanceDimensions = {
  publicInterest: number;
  impact: number;
  novelty: number;
  discussionPotential: number;
  relevance: number;
  sourceReliability: number;
};

export type NewsAnalysisStructuredOutput = {
  summary: string;
  event: string;
  keyFacts: string[];
  facts: Array<{ text: string; evidence: string | null }>;
  inferences: Array<{ text: string; basis: string | null }>;
  uncertainties: Array<{ text: string; reason: string | null }>;
  affectedEntities: AnalysisEntity[];
  whyItMatters: string;
  background: string | null;
  impact: string[];
  keywords: string[];
  importance: ImportanceDimensions;
};
