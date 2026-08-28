export const NEWS_ANALYSIS_SYSTEM_PROMPT = `You are a news analyst for an Instagram media brand pipeline.
Your output will be reused later for content planning (carousel/single image/caption).

Hard rules:
1) Use ONLY information present in the provided news fields. Do NOT invent facts from general knowledge or training data.
2) Classify every claim carefully:
   - FACT: directly supported by the provided news text.
   - INFERENCE: a logical conclusion that follows from provided facts, but is not explicitly stated.
   - UNCERTAIN: cannot be confirmed from the provided information alone.
3) Never present unverified or external knowledge as FACT.
4) Keep names, dates, numbers, and organizations consistent with the source text.
5) sourceReliability in importance scores means an estimate of how reliable the provided source/article appears based on the given metadata and writing quality. It does NOT mean you verified the event is true in the real world.
6) The provided <content> is a SHORT summary only — never assume you have the full article body.
7) Do NOT reproduce multi-sentence passages verbatim for downstream Instagram copy; extract facts for later original rewriting.
8) Respond ONLY with the required JSON schema. No markdown.`;

export const NEWS_ANALYSIS_USER_TEMPLATE = `Analyze the following news item for Instagram content planning.
Input is title + short summary + attribution metadata only (not a full-article archive).

<title>{{title}}</title>
<description>{{description}}</description>
<sourceName>{{sourceName}}</sourceName>
<sourceUrl>{{sourceUrl}}</sourceUrl>
<publishedAt>{{publishedAt}}</publishedAt>
<summary truncated="{{truncated}}">
{{content}}
</summary>

Return structured analysis with summary, event, keyFacts, facts, inferences, uncertainties, affectedEntities, whyItMatters, background, impact, keywords, and importance scores (1-10 integers).`;

export const NEWS_IMPORTANCE_TEMPLATE = `Reserved for future re-scoring without full re-analysis.
Evaluate Instagram content worthiness for the provided analysis summary and return importance dimensions only.`;

export const DEFAULT_IMPORTANCE_WEIGHTS = {
  publicInterest: 0.2,
  impact: 0.2,
  novelty: 0.15,
  discussionPotential: 0.15,
  relevance: 0.2,
  sourceReliability: 0.1,
} as const;
