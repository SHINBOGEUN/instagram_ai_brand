import { Injectable } from '@nestjs/common';
import { BrandGuide, ContentSlide } from '@prisma/client';

@Injectable()
export class ImagePromptBuilder {
  buildBackgroundPrompt(
    slide: Pick<
      ContentSlide,
      'headline' | 'subheadline' | 'body' | 'visualDirection' | 'role'
    >,
    brand: Pick<
      BrandGuide,
      | 'brandName'
      | 'primaryColor'
      | 'secondaryColor'
      | 'accentColor'
      | 'imageStyle'
      | 'toneOfVoice'
    >,
  ) {
    const visual = (slide.visualDirection ?? {}) as Record<string, unknown>;
    const imageStyle = (brand.imageStyle ?? {}) as Record<string, unknown>;

    const parts = [
      `Instagram carousel background for ${brand.brandName}.`,
      `Slide role: ${slide.role}.`,
      `Mood/tone: ${brand.toneOfVoice ?? 'clear and credible'}.`,
      `Topic context (do not render as text): ${slide.headline ?? ''}.`,
      visual.scene ? `Scene: ${String(visual.scene)}.` : null,
      visual.style ? `Visual style: ${String(visual.style)}.` : null,
      visual.mood ? `Mood: ${String(visual.mood)}.` : null,
      imageStyle.aesthetic
        ? `Brand aesthetic: ${String(imageStyle.aesthetic)}.`
        : null,
      `Color palette hints: primary ${brand.primaryColor ?? '#0F6E56'}, secondary ${brand.secondaryColor ?? '#10233F'}, accent ${brand.accentColor ?? '#E7F5F0'}.`,
      'Square 1:1 composition, clean negative space for text overlay, no embedded text or logos.',
    ];

    return parts.filter(Boolean).join(' ');
  }
}
