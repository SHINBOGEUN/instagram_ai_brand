import { ConfigService } from '@nestjs/config';
import { ContentOutputValidator } from './content-output.validator';
import { ContentPlan } from './content.types';

function samplePlan(overrides?: Partial<ContentPlan>): ContentPlan {
  return {
    contentType: 'CAROUSEL',
    targetAudience: 'tech readers',
    hook: 'What changed today?',
    angle: 'practical impact',
    slideCount: 5,
    ctaStrategy: 'ask a question',
    slides: [
      {
        order: 1,
        role: 'HOOK',
        purpose: 'hook',
        claimLevel: 'NONE',
        needsEvidence: false,
      },
      {
        order: 2,
        role: 'FACTS',
        purpose: 'facts',
        claimLevel: 'FACT',
        needsEvidence: true,
      },
      {
        order: 3,
        role: 'WHY',
        purpose: 'why',
        claimLevel: 'INFERENCE',
        needsEvidence: false,
      },
      {
        order: 4,
        role: 'IMPACT',
        purpose: 'impact',
        claimLevel: 'MIXED',
        needsEvidence: false,
      },
      {
        order: 5,
        role: 'CTA',
        purpose: 'cta',
        claimLevel: 'NONE',
        needsEvidence: false,
      },
    ],
    ...overrides,
  };
}

function sampleDraft(plan: ContentPlan) {
  return {
    title: 'AI update briefing',
    cta: 'Save this for later',
    attributionText: '출처: Test Wire',
    slides: plan.slides.map((slide) => ({
      order: slide.order,
      headline: slide.claimLevel === 'INFERENCE' ? '시장 영향 가능성이 있다' : '확인된 핵심',
      subheadline: null,
      body:
        slide.claimLevel === 'INFERENCE'
          ? '업계에서는 이번 발표가 단기 수요에 영향을 줄 수 있다고 보고 있습니다.'
          : '회사는 다음 주부터 제한적 도입을 시작한다고 밝혔다.',
      keyPoint: '핵심 한 줄',
      overlayText: 'KEY',
      claimLevel: slide.claimLevel,
      evidenceNote: slide.needsEvidence ? 'analysis.facts[0]' : null,
      visualDirection: {
        visualStyle: 'modern_news',
        composition: 'large_headline_with_subject',
        subject: 'news briefing',
        background: 'clean gradient',
        textPlacement: 'top',
        mood: 'professional',
        avoidEmbeddedText: true,
      },
    })),
    caption:
      '오늘 확인된 소식만 정리했습니다.\n\n핵심을 짧게 남기고, 확실하지 않은 전망은 구분했어요.\n\n저장해두면 좋아요.\n출처: Test Wire',
    hashtags: ['#ai', '#technews', '#briefing', '#startup', '#innovation'],
  };
}

describe('ContentOutputValidator', () => {
  const config = {
    get: (key: string) => {
      const map: Record<string, number> = {
        'content.carouselMinSlides': 3,
        'content.carouselMaxSlides': 8,
        'content.hashtagMin': 5,
        'content.hashtagMax': 10,
      };
      return map[key];
    },
  } as ConfigService;
  const validator = new ContentOutputValidator(config);

  it('accepts valid plan and draft', () => {
    const plan = validator.parsePlan(JSON.stringify(samplePlan()));
    const draft = validator.parseDraft(JSON.stringify(sampleDraft(plan)), plan);
    expect(draft.slides).toHaveLength(5);
    expect(draft.hashtags[0].startsWith('#')).toBe(true);
  });

  it('rejects carousel outside 3-8', () => {
    expect(() =>
      validator.parsePlan(
        JSON.stringify(
          samplePlan({
            slideCount: 2,
            slides: samplePlan().slides.slice(0, 2),
          }),
        ),
      ),
    ).toThrow(/between 3 and 8/);
  });

  it('rejects absolute wording on INFERENCE slides', () => {
    const plan = samplePlan();
    const draft = sampleDraft(plan);
    draft.slides[2].headline = '이 기술은 반드시 시장을 바꿀 것입니다';
    expect(() => validator.parseDraft(JSON.stringify(draft), plan)).toThrow(
      /INFERENCE/,
    );
  });

  it('rejects malformed JSON', () => {
    expect(() => validator.parsePlan('{bad')).toThrow(/malformed JSON/);
  });
});
