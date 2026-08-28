import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BrandGuide, ContentSlide } from '@prisma/client';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { StorageService } from './storage.service';

type RenderInput = {
  contentId: string;
  slide: Pick<
    ContentSlide,
    'id' | 'order' | 'headline' | 'subheadline' | 'body' | 'keyPoint' | 'overlayText'
  >;
  brand: Pick<
    BrandGuide,
    'primaryColor' | 'secondaryColor' | 'accentColor' | 'fontFamily'
  >;
  backgroundBuffer: Buffer;
};

@Injectable()
export class ImageRenderService {
  constructor(
    private readonly config: ConfigService,
    private readonly storage: StorageService,
  ) {}

  async renderSlide(input: RenderInput) {
    const width = this.config.get<number>('image.width', 1080);
    const height = this.config.get<number>('image.height', 1080);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const bg = await loadImage(input.backgroundBuffer);
    ctx.drawImage(bg, 0, 0, width, height);

    const overlay = input.brand.secondaryColor ?? '#10233F';
    ctx.fillStyle = `${overlay}CC`;
    ctx.fillRect(0, 0, width, height);

    const accent = input.brand.accentColor ?? '#E7F5F0';
    const fontFamily = input.brand.fontFamily ?? 'sans-serif';
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';

    let y = 120;
    const pad = 72;
    const maxWidth = width - pad * 2;

    if (input.slide.headline) {
      ctx.font = `bold 64px ${fontFamily}`;
      y = this.drawWrappedText(
        ctx,
        input.slide.headline,
        pad,
        y,
        maxWidth,
        72,
      );
      y += 24;
    }

    if (input.slide.subheadline) {
      ctx.font = `36px ${fontFamily}`;
      ctx.fillStyle = '#E2E8F0';
      y = this.drawWrappedText(
        ctx,
        input.slide.subheadline,
        pad,
        y,
        maxWidth,
        44,
      );
      y += 20;
    }

    if (input.slide.body) {
      ctx.font = `32px ${fontFamily}`;
      ctx.fillStyle = '#F8FAFC';
      y = this.drawWrappedText(ctx, input.slide.body, pad, y, maxWidth, 40);
      y += 20;
    }

    const footer = input.slide.keyPoint ?? input.slide.overlayText;
    if (footer) {
      ctx.font = `28px ${fontFamily}`;
      ctx.fillStyle = accent;
      const footerY = height - 140;
      this.drawWrappedText(ctx, footer, pad, footerY, maxWidth, 36);
    }

    const buffer = canvas.toBuffer('image/png');
    const relativePath = `${input.contentId}/rendered/slide-${input.slide.order}-v${Date.now()}.png`;
    const saved = await this.storage.saveImage(relativePath, buffer);
    return { buffer, ...saved };
  }

  private drawWrappedText(
    ctx: ReturnType<ReturnType<typeof createCanvas>['getContext']>,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
  ) {
    const words = text.split(/\s+/);
    let line = '';
    let cursorY = y;

    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cursorY);
        line = word;
        cursorY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, cursorY);
      cursorY += lineHeight;
    }
    return cursorY;
  }
}
