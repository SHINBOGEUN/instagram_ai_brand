export interface ImageGenerationRequest {
  prompt: string;
  model?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  /** Prefer background-only imagery; text overlays are applied by the app. */
  avoidEmbeddedText?: boolean;
  negativePrompt?: string;
}

export interface ImageGenerationResult {
  provider: string;
  model: string;
  /** Base64 payload or remote URL depending on provider. */
  imageBase64?: string;
  imageUrl?: string;
  mimeType?: string;
  /** Provider-reported output tokens (Gemini image token metering). */
  outputTokens?: number;
  raw?: unknown;
}

export interface ImageProvider {
  readonly name: string;
  generate(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}

export const IMAGE_PROVIDER = Symbol('IMAGE_PROVIDER');
