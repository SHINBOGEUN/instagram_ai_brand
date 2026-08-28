import { BrandGuide } from '@prisma/client';

export type VisualDirection = {
  visualStyle?: string;
  composition?: string;
  subject?: string;
  background?: string;
  textPlacement?: string;
  mood?: string;
  avoidEmbeddedText?: boolean;
};

/**
 * Semantic cues for what the image should depict.
 * These must NEVER be rendered as literal text in the image.
 */
export type ImagePromptSceneContext = {
  /** Short news theme (e.g. keyPoint or headline meaning). */
  themeHint?: string | null;
  /** Optional supporting scene detail (e.g. slide body gist). */
  sceneHint?: string | null;
};

const EMBEDDED_TEXT_BAN =
  'No text. No letters. No numbers. No watermark. No logo. No captions.';

const VAGUE_SUBJECT_RE =
  /^(abstract\s+)?(city|skyline|gradient|background|news|scene|context|image)(\s|$)/i;

export class ImagePromptBuilder {
  build(
    visualDirection: VisualDirection,
    brand: BrandGuide,
    brandVisual: Record<string, unknown>,
    sceneContext: ImagePromptSceneContext = {},
  ): { prompt: string; negativePrompt: string } {
    if (visualDirection.avoidEmbeddedText !== true) {
      throw new Error(
        'visualDirection.avoidEmbeddedText must be true for image generation',
      );
    }

    const imageStyle =
      brandVisual.imageStyle && typeof brandVisual.imageStyle === 'object'
        ? JSON.stringify(brandVisual.imageStyle)
        : 'clean editorial news photography';

    const subject = (visualDirection.subject ?? 'news-related scene').trim();
    const themeHint = this.cleanHint(sceneContext.themeHint);
    const sceneHint = this.cleanHint(sceneContext.sceneHint);
    const textPlacement =
      visualDirection.textPlacement ?? 'bottom third';

    const lines = [
      'Create a square 1:1 background image for an Instagram news slide.',
      'This is a photo/illustration background only. The app will overlay Korean text later.',
      `Visual style: ${visualDirection.visualStyle ?? 'editorial'}. Brand imageStyle hint: ${imageStyle}.`,
      this.buildSubjectLine(subject, themeHint),
      this.buildThemeGuidance(themeHint, sceneHint, subject),
      `Background: ${visualDirection.background ?? 'subtle depth with soft atmosphere'}.`,
      `Composition: ${visualDirection.composition ?? 'balanced subject with clear overlay zone'}.`,
      `Mood and lighting: ${visualDirection.mood ?? 'calm professional'}.`,
      `Leave clear empty negative space for text overlay at: ${textPlacement}. Keep faces/critical details out of that zone.`,
      `Brand color hints (subtle, not overpowering): primary ${brand.primaryColor ?? 'neutral'}, accent ${brand.accentColor ?? 'neutral'}.`,
      'Prefer concrete, news-relevant imagery over generic stock cityscapes or empty gradients when a news theme is provided.',
      EMBEDDED_TEXT_BAN,
      'Do not paint, write, stamp, or imprint any headline, key point, caption, or source wording into the image.',
      'Create an original AI illustration/photograph-style scene. Do not recreate a specific real news photo, wire-service frame, or photographer portfolio image.',
      'Do not imitate the composition, crop, or distinctive visual style of a particular news-outlet photograph.',
      'Do not depict recognizable real celebrities or identifiable private individuals. Prefer anonymous figures or silhouettes when people are needed.',
      'Do not render brand logos, trademarks, watermarks, or news-outlet mastheads.',
      'Text overlays (headline/source) are applied later by the app — leave clean negative space only.',
    ];

    return {
      prompt: lines.filter(Boolean).join('\n'),
      negativePrompt:
        'text, letters, numbers, words, typography, watermark, logo, caption, signature, label, title card, Korean characters, Hangul, English words, UI overlay, celebrity likeness, trademark, news photo replica',
    };
  }

  private cleanHint(value?: string | null): string | null {
    if (!value) return null;
    const trimmed = value.replace(/\s+/g, ' ').trim();
    return trimmed.length > 0 ? trimmed.slice(0, 180) : null;
  }

  private buildSubjectLine(subject: string, themeHint: string | null): string {
    if (themeHint && VAGUE_SUBJECT_RE.test(subject)) {
      return `Primary visual subject: depict the news theme visually — "${themeHint}" (interpret as imagery/symbols/setting, not as written text). Treat "${subject}" only as a weak style hint.`;
    }
    if (themeHint) {
      return `Primary visual subject: ${subject}. Ground the scene in the news theme: "${themeHint}" (visual metaphor only — never as written words).`;
    }
    return `Primary visual subject: ${subject}.`;
  }

  private buildThemeGuidance(
    themeHint: string | null,
    sceneHint: string | null,
    subject: string,
  ): string {
    const parts: string[] = [];
    if (themeHint) {
      parts.push(
        `News theme to visualize: ${themeHint}. Show the event, actors, place, or consequence through concrete visuals.`,
      );
    }
    if (sceneHint && sceneHint !== themeHint) {
      parts.push(`Supporting visual context: ${sceneHint}.`);
    }
    if (!themeHint && VAGUE_SUBJECT_RE.test(subject)) {
      parts.push(
        'Subject is generic — invent a specific editorial news moment (people, objects, environment) instead of a blank skyline or pure gradient.',
      );
    }
    return parts.join(' ');
  }
}
