import { ConfigService } from '@nestjs/config';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ImageRenderService } from './image-render.service';
import {
  findExistingFontPath,
  resolveKoreanFontCandidates,
} from './image-font.resolver';

describe('ImageRenderService', () => {
  const config = {
    get: jest.fn(() => undefined),
  } as unknown as ConfigService;

  const service = new ImageRenderService(config);

  it('bundled Noto Sans CJK KR font is available', () => {
    const candidates = resolveKoreanFontCandidates(__dirname);
    const fontPath = findExistingFontPath(candidates);
    expect(fontPath).not.toBeNull();
    expect(fontPath).toMatch(/NotoSansCJKkr-Regular\.otf$/);
  });

  it('renders PNG with text overlay', async () => {
    const canvas = createCanvas(64, 64);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#336699';
    ctx.fillRect(0, 0, 64, 64);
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
      headline: 'Test headline',
      subheadline: 'Sub',
      body: 'Body text',
      keyPoint: 'Key point',
      overlayText: null,
      claimLevel: 'FACT',
      showEvidence: false,
      evidenceNote: null,
      visualDirection: { textPlacement: 'bottom' },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const buffer = await service.render({
      originalBuffer,
      slide,
      brand,
      brandVisual: {
        carouselStyle: { padding: 8 },
        headlineStyle: { weight: 'bold', size: 14 },
        bodyStyle: { size: 10 },
      },
      content: { attributionText: '출처: Test', sourceName: 'Test' },
      width: 1080,
      height: 1080,
    });

    expect(buffer.length).toBeGreaterThan(100);
    expect(buffer[0]).toBe(0x89);
    expect(buffer[1]).toBe(0x50);
  });

  it('renders Korean headline, subheadline, keyPoint, and attribution', async () => {
    const canvas = createCanvas(1080, 1080);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#AA2222';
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
      id: 'slide-kr',
      contentId: 'c1',
      order: 1,
      role: 'HOOK',
      headline: '오늘의 주요 뉴스',
      subheadline: '새로운 정책이 발표됐습니다',
      body: '본문',
      keyPoint: '시장에 큰 변화가 예상됩니다',
      overlayText: null,
      claimLevel: 'FACT',
      showEvidence: false,
      evidenceNote: null,
      visualDirection: { textPlacement: 'bottom' },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const buffer = await service.render({
      originalBuffer,
      slide,
      brand,
      brandVisual: {
        carouselStyle: { padding: 48 },
        headlineStyle: { weight: 'bold', size: 42 },
        bodyStyle: { size: 20 },
      },
      content: {
        attributionText: '출처: 연합뉴스',
        sourceName: '연합뉴스',
      },
      width: 1080,
      height: 1080,
    });

    const rendered = await loadImage(buffer);
    const sampleCanvas = createCanvas(rendered.width, rendered.height);
    const sampleCtx = sampleCanvas.getContext('2d');
    sampleCtx.drawImage(rendered, 0, 0);

    const region = sampleCtx.getImageData(0, 720, 1080, 360);
    let brightPixels = 0;
    for (let i = 0; i < region.data.length; i += 4) {
      const r = region.data[i];
      const g = region.data[i + 1];
      const b = region.data[i + 2];
      if (r > 200 && g > 200 && b > 200) brightPixels++;
    }

    expect(buffer.length).toBeGreaterThan(5000);
    expect(brightPixels).toBeGreaterThan(500);
  });
});
