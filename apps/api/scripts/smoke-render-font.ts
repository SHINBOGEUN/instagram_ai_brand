/**
 * Font + render smoke test for Docker/Linux (no external API).
 * Usage: node dist/scripts/smoke-render-font.js
 */
import { join } from 'path';
import { SlideClaimLevel } from '@prisma/client';
import { createCanvas } from '@napi-rs/canvas';
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { ImageRenderService } from '../src/modules/image/image-render.service';
import {
  findExistingFontPath,
  resolveKoreanFontCandidates,
} from '../src/modules/image/image-font.resolver';

async function main() {
  const moduleDir = join(process.cwd(), 'src/modules/image');
  const candidates = resolveKoreanFontCandidates(moduleDir);
  const fontPath = findExistingFontPath(candidates);

  console.log('Font candidates checked:', candidates.length);
  console.log('Resolved font:', fontPath ?? 'NONE');

  if (!fontPath) {
    console.error('FONT_SMOKE_FAIL: no Korean font found');
    process.exit(1);
  }

  const config = new ConfigService(configuration());
  const render = new ImageRenderService(config);

  const canvas = createCanvas(1080, 1080);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#224488';
  ctx.fillRect(0, 0, 1080, 1080);
  const originalBuffer = canvas.toBuffer('image/png');

  const brand = {
    brandName: 'Brand',
    primaryColor: '#0F6E56',
    secondaryColor: '#10233F',
    accentColor: '#E7F5F0',
    fontFamily: 'sans-serif',
  } as import('@prisma/client').BrandGuide;

  const slide = {
    id: 'slide1',
    contentId: 'c1',
    order: 1,
    role: 'HOOK',
    headline: '오늘의 주요 뉴스',
    subheadline: '새로운 정책이 발표됐습니다',
    body: '본문',
    keyPoint: '시장에 큰 변화가 예상됩니다',
    overlayText: null,
    claimLevel: SlideClaimLevel.FACT,
    showEvidence: false,
    evidenceNote: null,
    visualDirection: { textPlacement: 'bottom' },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const buffer = await render.render({
    originalBuffer,
    slide,
    brand,
    brandVisual: {
      carouselStyle: { padding: 48 },
      headlineStyle: { weight: 'bold', size: 42 },
      bodyStyle: { size: 20 },
    },
    content: { attributionText: '출처: 연합뉴스', sourceName: '연합뉴스' },
    width: 1080,
    height: 1080,
  });

  if (buffer.length < 5000) {
    console.error('FONT_SMOKE_FAIL: rendered PNG too small');
    process.exit(1);
  }

  console.log('Rendered PNG bytes:', buffer.length);
  console.log('FONT_SMOKE_OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
