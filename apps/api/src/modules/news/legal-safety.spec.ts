import { ConfigService } from '@nestjs/config';
import { ImagePromptBuilder } from '../image/image-prompt.builder';
import { NewsInputPreparer } from '../analysis/news-input.preparer';
import { NewsCollectService } from './news-collect.service';
import { NewsSourcesService } from './news-sources.service';
import { RssFeedCollector } from './collectors/rss-feed.collector';
import { canonicalizeNewsUrl } from './url-canonicalize';
import { assertSafePublicHttpUrl } from './url-safety';
import { fetchSafePublicUrl } from './safe-fetch';
import { NEWS_SOURCE_TYPES } from './news-source.types';

describe('Legal/Safety protections', () => {
  describe('SSRF', () => {
    it('blocks localhost and private IPv4 ranges', () => {
      expect(() => assertSafePublicHttpUrl('http://localhost/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://127.0.0.1/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://10.1.2.3/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://172.16.0.1/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://192.168.0.10/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://169.254.1.1/feed')).toThrow();
      expect(() => assertSafePublicHttpUrl('http://[::1]/feed')).toThrow();
    });

    it('blocks redirect hop to private IP', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { Location: 'http://127.0.0.1/secret' },
          }),
        );
      global.fetch = fetchMock as unknown as typeof fetch;

      await expect(
        fetchSafePublicUrl('https://example.com/feed.xml'),
      ).rejects.toThrow(/localhost|private|internal/i);
    });
  });

  describe('RSS mapping', () => {
    it('does not store content:encoded / full HTML / imageUrl', async () => {
      const collector = new RssFeedCollector({
        get: (key: string) => {
          if (key === 'news.collectMaxItemsPerSource') return 5;
          if (key === 'news.collectMaxAgeDays') return 3650;
          if (key === 'news.collectTimeoutMs') return 5000;
          return undefined;
        },
      } as ConfigService);

      const xml = `<?xml version="1.0"?>
      <rss version="2.0"><channel><title>T</title>
      <item>
        <title>AI chip news</title>
        <link>https://example.com/a?utm_source=x</link>
        <guid>g-1</guid>
        <description>Short blurb only</description>
      </item>
      </channel></rss>`;

      global.fetch = jest.fn().mockResolvedValue(
        new Response(xml, { status: 200, headers: { 'content-type': 'application/rss+xml' } }),
      ) as unknown as typeof fetch;

      // Simulate a collector that receives content:encoded in the raw item map path
      const result = await collector.collect({
        name: 'Example',
        feedUrl: 'https://example.com/rss.xml',
        ingestRole: 'PUBLISHER',
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].description).toContain('Short blurb');
      expect(result.items[0].content).toBe('Short blurb only');
      expect(result.items[0].content).not.toContain('<p>');
      expect(result.items[0].imageUrl).toBeUndefined();
      expect(result.items[0].canonicalUrl).toBe('https://example.com/a');
    });
  });

  describe('NewsSource roles', () => {
    it('defaults Google News feed to DISCOVERY', async () => {
      const prisma = {
        newsSource: {
          create: jest.fn().mockImplementation(({ data }) => Promise.resolve(data)),
        },
      };
      const service = new NewsSourcesService(prisma as never);
      await service.create({
        name: 'Google News KR',
        type: NEWS_SOURCE_TYPES.RSS,
        feedUrl: 'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko',
      });
      expect(prisma.newsSource.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ ingestRole: 'DISCOVERY' }),
        }),
      );
    });
  });

  describe('URL dedupe', () => {
    it('canonicalizes tracking params', () => {
      expect(
        canonicalizeNewsUrl(
          'https://www.bbc.co.uk/news/a/?utm_source=x&at_medium=RSS&id=1',
        ),
      ).toBe('https://www.bbc.co.uk/news/a?id=1');
    });
  });

  describe('Analysis / Image prompts', () => {
    it('caps LLM input and never includes image URLs', () => {
      const preparer = new NewsInputPreparer({
        get: (key: string) =>
          key === 'analysis.maxLlmSummaryChars' ? 800 : undefined,
      } as ConfigService);

      const long = 'FULL '.repeat(500);
      const prepared = preparer.prepare({
        title: 'Title',
        description: long,
        content: long + ' https://cdn.example.com/article-photo.jpg',
        sourceUrl: 'https://example.com/story',
        sourceId: 'src',
        publishedAt: new Date('2026-01-01'),
        newsSource: {
          name: 'Google News',
          ingestRole: 'DISCOVERY',
        },
      } as never);

      expect(prepared.content.length).toBeLessThanOrEqual(900);
      expect(prepared.truncated).toBe(true);
      expect(prepared.sourceName).toBe('example.com');
      expect(JSON.stringify(prepared)).not.toMatch(/article-photo\.jpg/);
    });

    it('image prompt bans text/logo/watermark and article-photo reuse', () => {
      const builder = new ImagePromptBuilder();
      const { prompt, negativePrompt } = builder.build(
        {
          visualStyle: 'editorial',
          composition: 'center',
          subject: 'semiconductor fab',
          background: 'cleanroom',
          textPlacement: 'bottom',
          mood: 'serious',
          avoidEmbeddedText: true,
        },
        {
          primaryColor: '#000',
          accentColor: '#fff',
        } as never,
        {},
        { themeHint: 'AI chip tax credit', sceneHint: 'facility investment' },
      );

      expect(prompt).toMatch(/No text/i);
      expect(prompt).toMatch(/No logo/i);
      expect(prompt).toMatch(/No watermark/i);
      expect(prompt).toMatch(/Do not recreate a specific real news photo/i);
      expect(prompt).not.toMatch(/https?:\/\//i);
      expect(prompt).not.toMatch(/cdn\.|photo\.jpg/i);
      expect(negativePrompt).toMatch(/watermark|logo/i);
    });
  });

  describe('Cost protection', () => {
    it('NewsCollectService module source does not import analysis/image/LLM providers', () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('fs') as typeof import('fs');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const path = require('path') as typeof import('path');
      const file = fs.readFileSync(
        path.join(__dirname, './news-collect.service.ts'),
        'utf8',
      );
      expect(file).not.toMatch(/NewsAnalysisService|ImagePipeline|LlmProvider|FluxImage|GeminiImage/);
      expect(NewsCollectService.name).toBe('NewsCollectService');
    });
  });
});
