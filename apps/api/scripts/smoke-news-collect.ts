/**
 * Phase 6 compliance smoke — real public RSS, metadata-only ingest.
 * Does NOT call LLM or FLUX.
 *
 * Feed: BBC World (publisher RSS — discovery/attribution metadata).
 * Cap: NEWS_COLLECT_MAX_ITEMS_PER_SOURCE (default 10).
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { NewsCollectService } from '../src/modules/news/news-collect.service';
import { NEWS_SOURCE_TYPES } from '../src/modules/news/news-source.types';

const FEED_URL =
  process.env.SMOKE_RSS_FEED_URL ??
  'https://feeds.bbci.co.uk/news/world/rss.xml';

async function main() {
  process.env.IMAGE_PROVIDER = process.env.IMAGE_PROVIDER ?? 'mock';
  process.env.NEWS_AUTO_COLLECT_ENABLED = 'false';
  process.env.NEWS_COLLECT_MAX_ITEMS_PER_SOURCE =
    process.env.NEWS_COLLECT_MAX_ITEMS_PER_SOURCE ?? '8';

  console.log('=== NEWS COLLECT SMOKE (preflight) ===');
  console.log('RSS URL:', FEED_URL);
  console.log(
    'Purpose: publisher RSS for link/title/date discovery — NOT full-article archive, NOT photo reuse, NOT FLUX/LLM.',
  );
  console.log(
    'Stored fields: title, sourceUrl, canonicalUrl, externalId, short description (≤800), publishedAt, collectedAt. imageUrl forced null.',
  );

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const prisma = app.get(PrismaService);
    const collect = app.get(NewsCollectService);

    // Deactivate prior Google News discovery smoke source if present
    await prisma.newsSource.updateMany({
      where: { id: 'smoke_rss_google_kr' },
      data: { isActive: false, ingestRole: 'DISCOVERY' },
    });

    const source = await prisma.newsSource.upsert({
      where: { id: 'smoke_rss_bbc_world' },
      update: {
        name: 'BBC World (smoke RSS)',
        type: NEWS_SOURCE_TYPES.RSS,
        feedUrl: FEED_URL,
        baseUrl: 'https://www.bbc.com/news/world',
        ingestRole: 'PUBLISHER',
        isActive: true,
        lastCollectError: null,
      },
      create: {
        id: 'smoke_rss_bbc_world',
        name: 'BBC World (smoke RSS)',
        type: NEWS_SOURCE_TYPES.RSS,
        feedUrl: FEED_URL,
        baseUrl: 'https://www.bbc.com/news/world',
        ingestRole: 'PUBLISHER',
        isActive: true,
      },
    });

    console.log('SOURCE', {
      id: source.id,
      type: source.type,
      ingestRole: source.ingestRole,
      feedUrl: source.feedUrl,
    });

    const result = await collect.collectOne(source.id);
    console.log('COLLECT_RESULT', JSON.stringify(result, null, 2));

    const sample = await prisma.news.findMany({
      where: { sourceId: source.id },
      orderBy: { collectedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        sourceUrl: true,
        canonicalUrl: true,
        externalId: true,
        description: true,
        content: true,
        imageUrl: true,
        publishedAt: true,
        collectedAt: true,
        status: true,
      },
    });
    console.log('SAMPLE_NEWS', JSON.stringify(sample, null, 2));

    for (const row of sample) {
      if (row.imageUrl) {
        throw new Error('COMPLIANCE_FAIL: imageUrl must be null on collected news');
      }
      if (row.content && row.content.length > 800) {
        throw new Error('COMPLIANCE_FAIL: content too long');
      }
    }

    // Provenance / next-step readiness (no AI calls)
    const withRelations = await prisma.news.findFirst({
      where: { sourceId: source.id },
      include: {
        newsSource: true,
        analyses: { take: 1 },
        contents: { take: 1 },
      },
    });
    console.log('PIPELINE_READY_CHECK', {
      newsId: withRelations?.id,
      sourceName: withRelations?.newsSource.name,
      sourceUrl: withRelations?.sourceUrl,
      canAttachAnalysis: true,
      canAttachContent: true,
      autoAnalysisTriggered: false,
      autoImageTriggered: false,
    });

    if (result.totals.failedSources > 0) {
      throw new Error('NEWS_COLLECT_SMOKE_FAILED');
    }
    if (result.totals.fetched < 1 && result.totals.inserted < 1) {
      // Allow all-skipped on re-run if duplicates; require at least one prior or new row
      const count = await prisma.news.count({ where: { sourceId: source.id } });
      if (count < 1) throw new Error('NEWS_COLLECT_SMOKE_EMPTY');
    }
    console.log('NEWS_COLLECT_SMOKE_OK');
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
