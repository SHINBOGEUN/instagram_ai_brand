/**
 * Phase 7 Mock publishing smoke (no FLUX / Gemini / Instagram Graph).
 * Usage: npx ts-node -r tsconfig-paths/register scripts/smoke-publish-mock.ts
 */
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';
import {
  AnalysisStatus,
  ContentStatus,
  ContentType,
  ImageAssetRole,
  ImageAssetStatus,
  ImagePipelineStatus,
  PublicationStatus,
  SlideClaimLevel,
} from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';
import { PublicImageUrlService } from '../src/storage/public-image-url.service';
import { TokenCryptoService } from '../src/security/token-crypto.service';
import { MockInstagramPublisher } from '../src/modules/publication/instagram/mock-instagram.publisher';
import { InstagramGraphClient } from '../src/modules/publication/instagram/instagram-graph.client';
import { MetaConnectivityService } from '../src/modules/publication/meta-connectivity.service';
import { PublicImageUrlPreflightService } from '../src/modules/publication/public-image-url-preflight.service';
import { PublicationService } from '../src/modules/publication/publication.service';
import { PublishAssetValidator } from '../src/modules/publication/publish-asset.validator';
import { PublishConfirmationService } from '../src/modules/publication/publish-confirmation.service';

async function main() {
  process.env.INSTAGRAM_PUBLISHER = 'mock';
  process.env.AUTO_PUBLISH_ENABLED = 'true'; // must still be ignored
  process.env.INSTAGRAM_ALLOW_REAL_PUBLISH = 'false';
  process.env.TOKEN_ENCRYPTION_KEY =
    process.env.TOKEN_ENCRYPTION_KEY || 'a'.repeat(64);

  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const config = new ConfigService(configuration());
  const storage = new StorageService(config);
  const crypto = new TokenCryptoService(config);
  const publicUrls = new PublicImageUrlService(config, storage, crypto);
  const mockIg = new MockInstagramPublisher();
  const assets = new PublishAssetValidator(storage, config);
  const confirmations = new PublishConfirmationService(config, crypto);
  const graphClient = new InstagramGraphClient();
  const imagePreflight = new PublicImageUrlPreflightService(config);
  const meta = new MetaConnectivityService(
    config,
    crypto,
    graphClient,
    imagePreflight,
  );
  const publications = new PublicationService(
    prismaService,
    config,
    assets,
    publicUrls,
    confirmations,
    meta,
    mockIg,
  );

  const source = await prisma.newsSource.create({
    data: { name: 'BBC Smoke', type: 'MANUAL', ingestRole: 'PUBLISHER' },
  });
  const news = await prisma.news.create({
    data: {
      title: 'Phase7 publish smoke news',
      sourceId: source.id,
      sourceUrl: `https://example.com/smoke-publish-${Date.now()}`,
      status: 'COLLECTED',
    },
  });
  const analysis = await prisma.newsAnalysis.create({
    data: {
      newsId: news.id,
      version: 1,
      isLatest: true,
      status: AnalysisStatus.SUCCEEDED,
      summary: 'Smoke analysis summary',
      event: 'smoke-event',
    },
  });
  const brand = await prisma.brandGuide.findFirst({ where: { isDefault: true } });
  const content = await prisma.content.create({
    data: {
      type: ContentType.SINGLE_IMAGE,
      status: ContentStatus.GENERATED,
      version: 1,
      isLatest: true,
      title: 'Smoke IG title',
      caption: 'Smoke caption\nSource: BBC Smoke\nhttps://example.com',
      hashtags: ['news', 'smoke'],
      sourceName: 'BBC Smoke',
      sourceUrl: news.sourceUrl,
      attributionRequired: true,
      attributionText: 'Source: BBC Smoke',
      generationFingerprint: `smoke-gen-${Date.now()}`,
      newsId: news.id,
      newsAnalysisId: analysis.id,
      brandGuideId: brand?.id,
      imagePipelineStatus: ImagePipelineStatus.READY,
      slides: {
        create: [
          {
            order: 1,
            role: 'HOOK',
            headline: 'Smoke headline',
            subheadline: 'Smoke sub',
            body: 'Body',
            keyPoint: 'Key',
            claimLevel: SlideClaimLevel.FACT,
          },
        ],
      },
    },
    include: { slides: true },
  });

  const slide = content.slides[0];
  const rel = `images/${content.id}/${slide.id}/rendered.png`;
  const abs = storage.resolveAbsolutePath(rel);
  mkdirSync(join(abs, '..'), { recursive: true });
  writeFileSync(
    abs,
    Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]),
  );

  await prisma.contentImage.create({
    data: {
      contentId: content.id,
      slideId: slide.id,
      assetRole: ImageAssetRole.RENDERED,
      status: ImageAssetStatus.SUCCEEDED,
      isLatest: true,
      storagePath: rel,
      width: 1080,
      height: 1080,
      provider: 'mock',
    },
  });

  expectTrue(configuration().flags.autoPublishEnabled === false, 'AUTO_PUBLISH hard off');

  let pub = await publications.createForContent(content.id, 'smoke');
  pub = await publications.submitForReview(pub.id, 'smoke');
  pub = await publications.approve(pub.id, 'smoke-admin');
  expectTrue(pub.status === PublicationStatus.APPROVED, 'approved');
  expectTrue(mockIg.callCount === 0, 'no IG on approve');

  const preview = await publications.getFinalPreview(pub.id, 'smoke-admin');
  expectTrue(!!preview.payload.caption, 'final preview caption');
  expectTrue(
    preview.payload.primaryRenderedImageId !== null,
    'final preview rendered id',
  );

  const preflight = await publications.runPreflight(pub.id, 'smoke-admin');
  expectTrue(preflight.status === 'PASS', 'preflight pass');
  expectTrue(preflight.instagramApiCalls === 0, 'preflight no IG');
  expectTrue(
    preflight.payload.caption === preview.payload.caption,
    'preview caption == preflight caption',
  );

  pub = await publications.publish(
    pub.id,
    'smoke-admin',
    preflight.confirmationToken,
  );
  expectTrue(pub.status === PublicationStatus.PUBLISHED, 'published via mock');
  expectTrue(mockIg.callCount === 2, 'mock container+publish');
  expectTrue(!!pub.igMediaId, 'igMediaId set');

  try {
    await publications.publish(pub.id, 'smoke-admin', preflight.confirmationToken);
    throw new Error('duplicate publish should have failed');
  } catch (err) {
    const msg = String((err as { response?: { error?: string } })?.response?.error ?? err);
    expectTrue(msg.includes('PUBLISH_ALREADY_PUBLISHED'), 'duplicate blocked');
  }
  expectTrue(mockIg.callCount === 2, 'no extra IG after duplicate');

  console.log(
    JSON.stringify(
      {
        ok: true,
        publicationId: pub.id,
        status: pub.status,
        mockIgCalls: mockIg.callCount,
        note: 'No real Instagram / FLUX / Gemini API calls',
      },
      null,
      2,
    ),
  );

  // cleanup file only (DB rows left for inspection; optional wipe)
  try {
    rmSync(abs, { force: true });
  } catch {
    /* ignore */
  }

  await prisma.$disconnect();
}

function expectTrue(cond: boolean, label: string) {
  if (!cond) throw new Error(`ASSERT FAIL: ${label}`);
}

main().catch(async (err) => {
  console.error(err);
  process.exitCode = 1;
});
