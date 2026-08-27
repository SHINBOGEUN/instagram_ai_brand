import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContentDraft, ContentPlan } from './content.types';

const INFERENCE_ABSOLUTES =
  /(반드시|확실히|틀림없이|will definitely|guaranteed to|must change)/i;

@Injectable()
export class ContentOutputValidator {
  constructor(private readonly config: ConfigService) {}

  parsePlan(content: string): ContentPlan {
    const data = this.parseObject(content);
    const contentType = data.contentType;
    if (contentType !== 'SINGLE_IMAGE' && contentType !== 'CAROUSEL') {
      throw new BadRequestException('contentType must be SINGLE_IMAGE or CAROUSEL');
    }
    const slideCount = this.requireInt(data.slideCount, 'slideCount');
    const slides = this.requireArray(data.slides, 'slides');
    this.validateSlideCount(contentType, slideCount, slides.length);

    const planSlides = slides.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(`slides[${index}] must be object`);
      }
      const row = item as Record<string, unknown>;
      return {
        order: this.requireInt(row.order, `slides[${index}].order`),
        role: this.requireString(row.role, `slides[${index}].role`),
        purpose: this.requireString(row.purpose, `slides[${index}].purpose`),
        claimLevel: this.requireClaimLevel(
          row.claimLevel,
          `slides[${index}].claimLevel`,
        ),
        needsEvidence: this.requireBoolean(
          row.needsEvidence,
          `slides[${index}].needsEvidence`,
        ),
      };
    });

    this.ensureOrders(planSlides.map((s) => s.order));

    return {
      contentType,
      targetAudience: this.requireString(data.targetAudience, 'targetAudience'),
      hook: this.requireString(data.hook, 'hook'),
      angle: this.requireString(data.angle, 'angle'),
      slideCount,
      ctaStrategy: this.requireString(data.ctaStrategy, 'ctaStrategy'),
      slides: planSlides,
    };
  }

  parseDraft(content: string, plan: ContentPlan): ContentDraft {
    const data = this.parseObject(content);
    const slides = this.requireArray(data.slides, 'slides');
    if (slides.length !== plan.slideCount) {
      throw new BadRequestException(
        `draft slides length must equal plan.slideCount (${plan.slideCount})`,
      );
    }

    const draftSlides = slides.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(`slides[${index}] must be object`);
      }
      const row = item as Record<string, unknown>;
      const claimLevel = this.requireClaimLevel(
        row.claimLevel,
        `slides[${index}].claimLevel`,
      );
      const headline = this.requireString(row.headline, `slides[${index}].headline`);
      const body = this.requireString(row.body, `slides[${index}].body`);
      if (
        claimLevel === 'INFERENCE' &&
        (INFERENCE_ABSOLUTES.test(headline) || INFERENCE_ABSOLUTES.test(body))
      ) {
        throw new BadRequestException(
          `slides[${index}] uses absolute wording on an INFERENCE claim`,
        );
      }
      const visual = row.visualDirection;
      if (!visual || typeof visual !== 'object') {
        throw new BadRequestException(
          `slides[${index}].visualDirection must be object`,
        );
      }
      const v = visual as Record<string, unknown>;
      return {
        order: this.requireInt(row.order, `slides[${index}].order`),
        headline,
        subheadline: this.requireNullableString(
          row.subheadline,
          `slides[${index}].subheadline`,
        ),
        body,
        keyPoint: this.requireNullableString(
          row.keyPoint,
          `slides[${index}].keyPoint`,
        ),
        overlayText: this.requireNullableString(
          row.overlayText,
          `slides[${index}].overlayText`,
        ),
        claimLevel,
        evidenceNote: this.requireNullableString(
          row.evidenceNote,
          `slides[${index}].evidenceNote`,
        ),
        visualDirection: {
          visualStyle: this.requireString(v.visualStyle, 'visualStyle'),
          composition: this.requireString(v.composition, 'composition'),
          subject: this.requireString(v.subject, 'subject'),
          background: this.requireString(v.background, 'background'),
          textPlacement: this.requireString(v.textPlacement, 'textPlacement'),
          mood: this.requireString(v.mood, 'mood'),
          avoidEmbeddedText: this.requireBoolean(
            v.avoidEmbeddedText,
            'avoidEmbeddedText',
          ),
        },
      };
    });

    this.ensureOrders(draftSlides.map((s) => s.order));
    const hashtags = this.normalizeHashtags(
      this.requireArray(data.hashtags, 'hashtags') as unknown[],
    );

    return {
      title: this.requireString(data.title, 'title'),
      cta: this.requireString(data.cta, 'cta'),
      attributionText: this.requireString(data.attributionText, 'attributionText'),
      slides: draftSlides,
      caption: this.requireString(data.caption, 'caption'),
      hashtags,
    };
  }

  validateSlideCount(
    contentType: 'SINGLE_IMAGE' | 'CAROUSEL',
    slideCount: number,
    slidesLength: number,
  ) {
    if (slideCount !== slidesLength) {
      throw new BadRequestException('slideCount must match slides.length');
    }
    if (contentType === 'SINGLE_IMAGE') {
      if (slideCount !== 1) {
        throw new BadRequestException('SINGLE_IMAGE requires exactly 1 slide');
      }
      return;
    }
    const min = this.config.get<number>('content.carouselMinSlides') ?? 3;
    const max = this.config.get<number>('content.carouselMaxSlides') ?? 8;
    if (slideCount < min || slideCount > max) {
      throw new BadRequestException(
        `CAROUSEL slideCount must be between ${min} and ${max}`,
      );
    }
  }

  normalizeHashtags(values: unknown[]): string[] {
    const min = this.config.get<number>('content.hashtagMin') ?? 5;
    const max = this.config.get<number>('content.hashtagMax') ?? 10;
    const normalized = values.map((value, index) => {
      if (typeof value !== 'string' || !value.trim()) {
        throw new BadRequestException(`hashtags[${index}] invalid`);
      }
      const tag = value.trim().replace(/\s+/g, '');
      return tag.startsWith('#') ? tag.toLowerCase() : `#${tag.toLowerCase()}`;
    });
    const unique = [...new Set(normalized)];
    if (unique.length < min || unique.length > max) {
      throw new BadRequestException(
        `hashtags count must be between ${min} and ${max}`,
      );
    }
    return unique;
  }

  private parseObject(content: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('root');
      }
      return parsed as Record<string, unknown>;
    } catch {
      throw new BadRequestException('AI returned malformed JSON');
    }
  }

  private requireArray(value: unknown, field: string): unknown[] {
    if (!Array.isArray(value)) {
      throw new BadRequestException(`${field} must be an array`);
    }
    return value;
  }

  private requireString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} must be a non-empty string`);
    }
    return value.trim();
  }

  private requireNullableString(value: unknown, field: string): string | null {
    if (value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException(`${field} must be string or null`);
    }
    return value.trim() || null;
  }

  private requireInt(value: unknown, field: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new BadRequestException(`${field} must be an integer`);
    }
    return value;
  }

  private requireBoolean(value: unknown, field: string): boolean {
    if (typeof value !== 'boolean') {
      throw new BadRequestException(`${field} must be boolean`);
    }
    return value;
  }

  private requireClaimLevel(
    value: unknown,
    field: string,
  ): 'FACT' | 'INFERENCE' | 'MIXED' | 'NONE' {
    if (
      value !== 'FACT' &&
      value !== 'INFERENCE' &&
      value !== 'MIXED' &&
      value !== 'NONE'
    ) {
      throw new BadRequestException(`${field} invalid claimLevel`);
    }
    return value;
  }

  private ensureOrders(orders: number[]) {
    const sorted = [...orders].sort((a, b) => a - b);
    sorted.forEach((order, index) => {
      if (order !== index + 1) {
        throw new BadRequestException('slide orders must be contiguous from 1');
      }
    });
  }
}
