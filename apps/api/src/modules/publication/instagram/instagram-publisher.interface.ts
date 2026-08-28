export type InstagramPublishInput = {
  publicationId: string;
  contentId: string;
  caption: string;
  /** Public HTTPS URLs Instagram can fetch */
  imageUrls: string[];
  existingContainerId?: string | null;
  existingMediaId?: string | null;
  /** Persist container id before media_publish (crash safety) */
  onContainerCreated?: (containerId: string) => Promise<void>;
};

export type InstagramPublishResult = {
  containerId: string;
  mediaId: string;
  permalink?: string;
  rawResponse: Record<string, unknown>;
};

export interface InstagramPublisher {
  /** Number of Instagram Graph API-equivalent calls made (mock tracks this). */
  readonly callCount: number;
  resetCallCount(): void;
  publish(input: InstagramPublishInput): Promise<InstagramPublishResult>;
}

export const INSTAGRAM_PUBLISHER = Symbol('INSTAGRAM_PUBLISHER');
