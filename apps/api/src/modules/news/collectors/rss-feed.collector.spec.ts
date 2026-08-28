import { ConfigService } from '@nestjs/config';
import { RssFeedCollector } from './rss-feed.collector';

describe('RssFeedCollector', () => {
  it('maps RSS metadata only (no article body / imageUrl)', async () => {
    const collector = new RssFeedCollector({
      get: (key: string) => {
        if (key === 'news.collectTimeoutMs') return 5000;
        if (key === 'news.collectMaxItemsPerSource') return 10;
        if (key === 'news.collectMaxAgeDays') return 3650;
        if (key === 'news.userAgent') return 'test-agent';
        return undefined;
      },
    } as ConfigService);

    const xml = `<?xml version="1.0"?>
      <rss version="2.0"><channel><title>Test Feed</title>
      <item>
        <title>반도체 지원 확대</title>
        <link>https://example.com/news/1?utm_source=rss</link>
        <guid>guid-1</guid>
        <description>정부가 AI 반도체 세액공제를 확대한다</description>
        <pubDate>${new Date().toUTCString()}</pubDate>
      </item>
      <item>
        <title>missing link</title>
        <description>skip me</description>
      </item>
      </channel></rss>`;

    global.fetch = jest.fn().mockResolvedValue(
      new Response(xml, {
        status: 200,
        headers: { 'content-type': 'application/rss+xml' },
      }),
    ) as unknown as typeof fetch;

    const result = await collector.collect({
      name: 'Example',
      feedUrl: 'https://example.com/rss.xml',
      ingestRole: 'PUBLISHER',
    });

    expect(global.fetch).toHaveBeenCalled();
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      title: '반도체 지원 확대',
      sourceUrl: 'https://example.com/news/1?utm_source=rss',
      externalId: 'guid-1',
    });
    expect(result.items[0].canonicalUrl).not.toContain('utm_source');
    expect(result.items[0].imageUrl).toBeUndefined();
    expect(result.skipped.some((s) => s.reason === 'missing_link')).toBe(true);
  });

  it('rejects localhost feedUrl (SSRF)', async () => {
    const collector = new RssFeedCollector({
      get: () => undefined,
    } as unknown as ConfigService);

    await expect(
      collector.collect({
        name: 'Evil',
        feedUrl: 'http://127.0.0.1/feed.xml',
      }),
    ).rejects.toThrow(/localhost|private|internal/i);
  });
});
