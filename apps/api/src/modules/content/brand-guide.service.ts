import { Injectable, OnModuleInit } from '@nestjs/common';
import { BrandGuide, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_BRAND_SEED = {
  brandName: 'Default News Brand',
  brandDescription: 'Clear, credible Instagram news explainers.',
  targetAudience: 'Curious professionals who want fast verified context',
  toneOfVoice: 'clear, calm, credible, mobile-first',
  prohibitedExpressions: ['충격', '소름', '반드시 망한다', '확정 폭등'],
  preferredExpressions: ['핵심은', '지금까지 확인된 사실', '가능성은'],
  emojiPolicy: { enabled: false, maxPerCaption: 0 },
  hashtagPolicy: {
    min: 5,
    max: 10,
    avoidGeneric: true,
  },
  ctaStyle: 'Ask one thoughtful question or invite save/share for the briefing.',
  contentRules:
    'Lead with a hook. Prefer facts over speculation. Mark inferences softly. Always attribute source.',
  primaryColor: '#0F6E56',
  secondaryColor: '#10233F',
  accentColor: '#E7F5F0',
  isDefault: true,
  isActive: true,
};

@Injectable()
export class BrandGuideService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      const existing = await this.prisma.brandGuide.findFirst({
        where: { isDefault: true },
      });
      if (!existing) {
        await this.prisma.brandGuide.create({ data: DEFAULT_BRAND_SEED });
      }
    } catch {
      // degraded boot without DB
    }
  }

  async getActive(): Promise<BrandGuide> {
    const active = await this.prisma.brandGuide.findFirst({
      where: { isActive: true, isDefault: true },
    });
    if (active) return active;
    const anyActive = await this.prisma.brandGuide.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (anyActive) return anyActive;
    return this.prisma.brandGuide.create({ data: DEFAULT_BRAND_SEED });
  }

  async getOne(id?: string) {
    if (!id) return this.getActive();
    const found = await this.prisma.brandGuide.findUnique({ where: { id } });
    return found ?? this.getActive();
  }

  async update(id: string, data: Prisma.BrandGuideUpdateInput) {
    return this.prisma.brandGuide.update({ where: { id }, data });
  }

  toPromptJson(brand: BrandGuide) {
    return {
      brandName: brand.brandName,
      brandDescription: brand.brandDescription,
      targetAudience: brand.targetAudience,
      toneOfVoice: brand.toneOfVoice,
      prohibitedExpressions: brand.prohibitedExpressions,
      preferredExpressions: brand.preferredExpressions,
      emojiPolicy: brand.emojiPolicy,
      hashtagPolicy: brand.hashtagPolicy,
      ctaStyle: brand.ctaStyle,
      contentRules: brand.contentRules,
    };
  }

  /** Visual fields for image prompt building and rendering (Phase 5). */
  toVisualJson(brand: BrandGuide) {
    return {
      primaryColor: brand.primaryColor,
      secondaryColor: brand.secondaryColor,
      accentColor: brand.accentColor,
      fontFamily: brand.fontFamily,
      imageStyle: brand.imageStyle,
      carouselStyle: brand.carouselStyle,
      headlineStyle: brand.headlineStyle,
      bodyStyle: brand.bodyStyle,
    };
  }
}
