import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BrandGuide, Content, ContentSlide } from '@prisma/client';
import { GlobalFonts, createCanvas, loadImage } from '@napi-rs/canvas';
import { VisualDirection } from './image-prompt.builder';
import {
  findExistingFontPath,
  resolveKoreanFontCandidates,
} from './image-font.resolver';

type RenderInput = {
  originalBuffer: Buffer;
  slide: ContentSlide;
  brand: BrandGuide;
  brandVisual: Record<string, unknown>;
  content: Pick<Content, 'attributionText' | 'sourceName'>;
  width: number;
  height: number;
};

@Injectable()
export class ImageRenderService {
  private readonly logger = new Logger(ImageRenderService.name);
  private customFontFamily: string | null = null;

  constructor(private readonly config: ConfigService) {}

  private ensureFont(): string {
    if (this.customFontFamily) return this.customFontFamily;

    const configured = this.config.get<string>('image.fontPath');
    const candidates = resolveKoreanFontCandidates(__dirname, configured);
    const fontPath = findExistingFontPath(candidates);

    if (fontPath) {
      try {
        GlobalFonts.registerFromPath(fontPath, 'BrandFont');
        this.customFontFamily = 'BrandFont';
        this.logger.log(`Registered Korean font from ${fontPath}`);
        return this.customFontFamily;
      } catch (err) {
        this.logger.error(
          `Failed to register Korean font at ${fontPath}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    this.logger.error(
      `No Korean/CJK font file found. Korean text may render as tofu (□). ` +
        `Set IMAGE_FONT_PATH or add Noto Sans CJK to apps/api/assets/fonts. ` +
        `Searched: ${candidates.join('; ')}`,
    );
    return 'sans-serif';
  }

  async render(input: RenderInput): Promise<Buffer> {
    const fontFamily = this.ensureFont();
    const { width, height } = input;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const bg = await loadImage(input.originalBuffer);
    ctx.drawImage(bg, 0, 0, width, height);

    const visual = (input.slide.visualDirection ?? {}) as VisualDirection;
    const placement = (visual.textPlacement ?? 'bottom').toLowerCase();
    const isTop = placement.includes('top');

    const overlayColor = input.brand.secondaryColor ?? '#10233F';
    const gradient = ctx.createLinearGradient(
      0,
      isTop ? 0 : height * 0.45,
      0,
      isTop ? height * 0.55 : height,
    );
    if (isTop) {
      gradient.addColorStop(0, this.withAlpha(overlayColor, 0.85));
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, this.withAlpha(overlayColor, 0.88));
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const padding = this.numberFromJson(input.brandVisual.carouselStyle, 'padding', 48);
    const headlineSize = this.numberFromJson(
      input.brandVisual.headlineStyle,
      'size',
      42,
    );
    const bodySize = this.numberFromJson(input.brandVisual.bodyStyle, 'size', 20);
    const headlineWeight = this.stringFromJson(
      input.brandVisual.headlineStyle,
      'weight',
      'bold',
    );

    const lines: string[] = [];
    if (input.slide.headline) lines.push(input.slide.headline);
    if (input.slide.subheadline) lines.push(input.slide.subheadline);
    if (input.slide.keyPoint) lines.push(input.slide.keyPoint);

    const attribution =
      input.content.attributionText ||
      (input.content.sourceName ? `출처: ${input.content.sourceName}` : '');

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';

    let y = isTop ? padding : height - padding;
    const maxWidth = width - padding * 2;

    for (const line of lines) {
      ctx.font = `${headlineWeight} ${headlineSize}px ${fontFamily}`;
      const wrapped = this.wrapText(ctx, line, maxWidth);
      for (const row of wrapped) {
        if (isTop) {
          ctx.fillText(row, padding, y);
          y += headlineSize * 1.2;
        } else {
          y -= headlineSize * 1.2;
          ctx.fillText(row, padding, y);
        }
      }
    }

    if (attribution) {
      ctx.font = `${bodySize}px ${fontFamily}`;
      const attrWrapped = this.wrapText(ctx, attribution, maxWidth);
      const attrBlockHeight = attrWrapped.length * bodySize * 1.3;
      const attrY = isTop ? y + 12 : height - padding - attrBlockHeight;
      let ay = attrY;
      for (const row of attrWrapped) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(row, padding, ay);
        ay += bodySize * 1.3;
      }
    }

    if (this.config.get<boolean>('image.showAiGeneratedLabel')) {
      const label =
        this.config.get<string>('image.aiGeneratedLabelText') ??
        'AI 생성 이미지';
      ctx.font = `12px ${fontFamily}`;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      const metrics = ctx.measureText(label);
      ctx.fillText(label, width - padding - metrics.width, height - padding + 4);
    }

    return canvas.toBuffer('image/png');
  }

  private wrapText(
    ctx: { measureText: (t: string) => { width: number } },
    text: string,
    maxWidth: number,
  ): string[] {
    if (!/\s/.test(text) && text.length > 1) {
      const lines: string[] = [];
      let current = '';
      for (const ch of text) {
        const test = current + ch;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = ch;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      return lines;
    }

    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [text];
  }

  private withAlpha(hex: string, alpha: number): string {
    if (hex.startsWith('#') && hex.length === 7) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    return `rgba(0,0,0,${alpha})`;
  }

  private numberFromJson(
    json: unknown,
    key: string,
    fallback: number,
  ): number {
    if (json && typeof json === 'object' && key in (json as object)) {
      const v = (json as Record<string, unknown>)[key];
      if (typeof v === 'number') return v;
    }
    return fallback;
  }

  private stringFromJson(
    json: unknown,
    key: string,
    fallback: string,
  ): string {
    if (json && typeof json === 'object' && key in (json as object)) {
      const v = (json as Record<string, unknown>)[key];
      if (typeof v === 'string') return v;
    }
    return fallback;
  }
}
