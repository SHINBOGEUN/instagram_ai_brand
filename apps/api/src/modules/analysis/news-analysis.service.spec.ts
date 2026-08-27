import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AnalysisStatus, NewsStatus } from '@prisma/client';
import { LlmProviderFactory } from '../../ai/llm/llm-provider.factory';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AnalysisOutputValidator } from './analysis-output.validator';
import { ImportanceScoreService } from './importance-score.service';
import { NewsAnalysisService } from './news-analysis.service';
import { NewsInputPreparer } from './news-input.preparer';
import { PromptTemplateService } from './prompt-template.service';

function mockStructured(overrides?: Record<string, unknown>) {
  return {
    summary: '요약',
    event: '사건이 발생했다',
    keyFacts: ['핵심 사실 1'],
    facts: [{ text: '기사가 명시한 사실', evidence: '본문 1문단' }],
    inferences: [{ text: '시장이 반응할 수 있다', basis: '발표 내용' }],
    uncertainties: [{ text: '규모는 미확인', reason: '수치 미제공' }],
    affectedEntities: [{ name: 'Acme', type: 'company', role: 'subject' }],
    whyItMatters: '이유가 있다',
    background: '배경',
    impact: ['단기 영향'],
    keywords: ['AI', '뉴스'],
    importance: {
      publicInterest: 8,
      impact: 7,
      novelty: 6,
      discussionPotential: 7,
      relevance: 8,
      sourceReliability: 7,
    },
    ...overrides,
  };
}

describe('NewsAnalysisService', () => {
  let service: NewsAnalysisService;
  let prisma: any;
  let llmComplete: jest.Mock;

  const source = {
    id: 'src_1',
    name: 'Test Wire',
    type: 'MANUAL',
    baseUrl: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const techNews = {
    id: 'news_tech',
    title: 'OpenAI releases smaller reasoning model',
    description: 'A cheaper model for developers',
    content:
      'OpenAI announced a smaller reasoning model aimed at developers. Pricing starts lower than previous versions.',
    sourceUrl: 'https://example.com/tech',
    author: 'Tech Desk',
    publishedAt: new Date('2026-08-01'),
    category: 'tech',
    language: 'en',
    imageUrl: null,
    status: NewsStatus.COLLECTED,
    collectedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    sourceId: 'src_1',
    topicId: null,
    newsSource: source,
  };

  beforeEach(async () => {
    llmComplete = jest.fn();
    prisma = {
      news: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      newsAnalysis: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsAnalysisService,
        AnalysisOutputValidator,
        NewsInputPreparer,
        {
          provide: ImportanceScoreService,
          useValue: {
            compute: jest.fn().mockResolvedValue({
              finalScore: 7.3,
              scoreBreakdown: { finalScore: 7.3 },
            }),
          },
        },
        {
          provide: PromptTemplateService,
          useValue: {
            getActive: jest.fn().mockResolvedValue({
              key: 'NEWS_ANALYSIS',
              version: 1,
              template: JSON.stringify({
                system: 'sys',
                user: 'title={{title}} content={{content}}',
              }),
            }),
          },
        },
        {
          provide: LlmProviderFactory,
          useValue: {
            getProvider: () => ({
              name: 'openai',
              complete: llmComplete,
            }),
          },
        },
        {
          provide: AiUsageService,
          useValue: {
            record: jest.fn().mockResolvedValue({ id: 'usage_1' }),
          },
        },
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'analysis.maxContentChars') return 8000;
              if (key === 'llm.model') return 'gpt-4o-mini';
              return undefined;
            },
          },
        },
      ],
    }).compile();

    service = module.get(NewsAnalysisService);
  });

  it('analyzes news and stores FACT/INFERENCE/UNCERTAIN with usage', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst
      .mockResolvedValueOnce(null) // running
      .mockResolvedValueOnce(null) // reusable
      .mockResolvedValueOnce(null); // latest version
    prisma.newsAnalysis.create.mockResolvedValue({
      id: 'an_1',
      newsId: 'news_tech',
      version: 1,
      status: AnalysisStatus.RUNNING,
    });
    llmComplete.mockResolvedValue({
      provider: 'openai',
      model: 'gpt-4o-mini',
      content: JSON.stringify(mockStructured()),
      inputTokens: 100,
      outputTokens: 200,
      totalTokens: 300,
      raw: { usage: { prompt_tokens: 100, completion_tokens: 200 } },
    });
    prisma.newsAnalysis.updateMany.mockResolvedValue({ count: 0 });
    prisma.newsAnalysis.update.mockResolvedValue({
      id: 'an_1',
      status: AnalysisStatus.SUCCEEDED,
      facts: mockStructured().facts,
      inferences: mockStructured().inferences,
      uncertainties: mockStructured().uncertainties,
      importanceScore: 7.3,
      isLatest: true,
    });
    prisma.news.update.mockResolvedValue({ ...techNews, status: 'ANALYZED' });

    const result = await service.analyze('news_tech');
    expect(result.reused).toBe(false);
    expect(result.analysis.status).toBe(AnalysisStatus.SUCCEEDED);
    expect(llmComplete).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed JSON', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst.mockResolvedValue(null);
    prisma.newsAnalysis.create.mockResolvedValue({
      id: 'an_bad',
      version: 1,
    });
    llmComplete.mockResolvedValue({
      provider: 'openai',
      model: 'gpt-4o-mini',
      content: '{not-json',
      inputTokens: 1,
      outputTokens: 1,
    });
    prisma.newsAnalysis.update.mockResolvedValue({});

    await expect(service.analyze('news_tech')).rejects.toThrow(/malformed JSON/i);
    expect(prisma.newsAnalysis.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: AnalysisStatus.FAILED }),
      }),
    );
  });

  it('rejects invalid importance scores', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst.mockResolvedValue(null);
    prisma.newsAnalysis.create.mockResolvedValue({ id: 'an_2', version: 1 });
    llmComplete.mockResolvedValue({
      provider: 'openai',
      model: 'gpt-4o-mini',
      content: JSON.stringify(
        mockStructured({
          importance: {
            publicInterest: 99,
            impact: 7,
            novelty: 6,
            discussionPotential: 7,
            relevance: 8,
            sourceReliability: 7,
          },
        }),
      ),
    });
    prisma.newsAnalysis.update.mockResolvedValue({});

    await expect(service.analyze('news_tech')).rejects.toThrow(/1 and 10/);
  });

  it('reuses previous successful analysis when fingerprint matches', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'an_old',
        status: AnalysisStatus.SUCCEEDED,
        isLatest: true,
      });

    const result = await service.analyze('news_tech', { force: false });
    expect(result.reused).toBe(true);
    expect(llmComplete).not.toHaveBeenCalled();
  });

  it('force reanalyze calls LLM even if reusable exists', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst
      .mockResolvedValueOnce(null) // running
      .mockResolvedValueOnce({ version: 1 }); // latest version
    prisma.newsAnalysis.create.mockResolvedValue({ id: 'an_3', version: 2 });
    llmComplete.mockResolvedValue({
      provider: 'openai',
      model: 'gpt-4o-mini',
      content: JSON.stringify(mockStructured()),
      inputTokens: 10,
      outputTokens: 20,
      totalTokens: 30,
    });
    prisma.newsAnalysis.updateMany.mockResolvedValue({ count: 1 });
    prisma.newsAnalysis.update.mockResolvedValue({
      id: 'an_3',
      status: AnalysisStatus.SUCCEEDED,
    });
    prisma.news.update.mockResolvedValue({});

    const result = await service.analyze('news_tech', { force: true });
    expect(result.reused).toBe(false);
    expect(llmComplete).toHaveBeenCalledTimes(1);
  });

  it('blocks concurrent RUNNING analysis', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst.mockResolvedValue({
      id: 'running',
      status: AnalysisStatus.RUNNING,
    });

    await expect(service.analyze('news_tech')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('keeps previous latest on failure', async () => {
    prisma.news.findUnique.mockResolvedValue(techNews);
    prisma.newsAnalysis.findFirst.mockResolvedValue(null);
    prisma.newsAnalysis.create.mockResolvedValue({ id: 'an_fail', version: 2 });
    llmComplete.mockRejectedValue(new Error('boom'));
    prisma.newsAnalysis.update.mockResolvedValue({
      id: 'an_fail',
      status: AnalysisStatus.FAILED,
      isLatest: false,
    });

    await expect(service.analyze('news_tech')).rejects.toThrow('boom');
    expect(prisma.newsAnalysis.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: AnalysisStatus.FAILED,
          isLatest: false,
        }),
      }),
    );
    expect(prisma.newsAnalysis.updateMany).not.toHaveBeenCalled();
  });
});

describe('AnalysisOutputValidator with sample news domains', () => {
  const validator = new AnalysisOutputValidator();

  it('accepts tech/AI structured sample', () => {
    const out = validator.parseAndValidate(
      JSON.stringify(mockStructured({ keywords: ['AI', 'OpenAI'] })),
    );
    expect(out.facts[0].text).toContain('사실');
    expect(out.inferences).toHaveLength(1);
    expect(out.uncertainties).toHaveLength(1);
  });

  it('accepts business sample', () => {
    const out = validator.parseAndValidate(
      JSON.stringify(
        mockStructured({
          summary: '기업이 실적을 발표했다',
          event: '분기 실적 발표',
          keywords: ['실적', '기업'],
        }),
      ),
    );
    expect(out.event).toContain('실적');
  });

  it('accepts society sample', () => {
    const out = validator.parseAndValidate(
      JSON.stringify(
        mockStructured({
          summary: '지자체가 정책을 발표했다',
          keywords: ['사회', '정책'],
        }),
      ),
    );
    expect(out.keywords).toContain('사회');
  });
});
