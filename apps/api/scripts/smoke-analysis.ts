/**
 * Manual smoke test (not part of CI).
 *
 * Prerequisites:
 * - PostgreSQL running + migrations applied
 * - OPENAI_API_KEY set in root .env
 * - API dependencies installed
 *
 * Usage (from apps/api):
 *   npx ts-node -r tsconfig-paths/register scripts/smoke-analysis.ts
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { NewsAnalysisService } from '../src/modules/analysis/news-analysis.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const prisma = app.get(PrismaService);
  const analysis = app.get(NewsAnalysisService);

  const source = await prisma.newsSource.upsert({
    where: { id: 'smoke_source' },
    update: { name: 'Smoke Wire', isActive: true },
    create: {
      id: 'smoke_source',
      name: 'Smoke Wire',
      type: 'MANUAL',
      isActive: true,
    },
  });

  const news = await prisma.news.create({
    data: {
      title: 'Smoke test: company announces AI feature rollout',
      description: 'A limited rollout begins next week.',
      content:
        'Acme Corp announced a limited AI feature rollout starting next week for enterprise customers in Korea. The company did not disclose pricing.',
      sourceId: source.id,
      sourceUrl: `https://example.com/smoke-${Date.now()}`,
      publishedAt: new Date(),
      category: 'tech',
      language: 'en',
    },
  });

  console.log('newsId=', news.id);
  const first = await analysis.analyze(news.id, { force: false });
  console.log('first.reused=', first.reused, 'status=', first.analysis.status);
  console.log('importance=', first.analysis.importanceScore);
  console.log('facts=', first.analysis.facts);

  const second = await analysis.analyze(news.id, { force: false });
  console.log('second.reused=', second.reused);

  const forced = await analysis.analyze(news.id, { force: true });
  console.log('forced.reused=', forced.reused, 'version=', forced.analysis.version);

  const usage = await prisma.aIUsageLog.findMany({
    where: { operation: 'NEWS_ANALYSIS' },
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  console.log(
    'usage=',
    usage.map((u) => ({
      model: u.model,
      in: u.inputTokens,
      out: u.outputTokens,
      cost: u.estimatedCost,
    })),
  );

  await app.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
