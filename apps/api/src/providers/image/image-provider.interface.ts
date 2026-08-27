export interface ImageGenerationRequest {
  prompt: string;
  model?: string;
  width?: number;
  height?: number;
  /** Prefer background-only imagery; text overlays are applied by the app. */
  avoidEmbeddedText?: boolean;
}

export interface ImageGenerationResult {
  provider: string;
  model: string;
  /** Base64 payload or remote URL depending on provider. */
  imageBase64?: string;
  imageUrl?: string;
  mimeType?: string;
  raw?: unknown;
}

export interface ImageProvider {
  readonly name: string;
  generate(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}

export const IMAGE_PROVIDER = Symbol('IMAGE_PROVIDER');
