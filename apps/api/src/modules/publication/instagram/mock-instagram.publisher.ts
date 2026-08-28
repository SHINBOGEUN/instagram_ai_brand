import { Injectable } from '@nestjs/common';
import {
  InstagramPublisher,
  InstagramPublishInput,
  InstagramPublishResult,
} from './instagram-publisher.interface';

/**
 * Mock Instagram publisher — NEVER calls Meta Graph API.
 * Default when INSTAGRAM_PUBLISHER=mock (Phase 8 default).
 */
@Injectable()
export class MockInstagramPublisher implements InstagramPublisher {
  private calls = 0;

  get callCount(): number {
    return this.calls;
  }

  resetCallCount(): void {
    this.calls = 0;
  }

  async publish(input: InstagramPublishInput): Promise<InstagramPublishResult> {
    if (input.existingMediaId) {
      return {
        containerId: input.existingContainerId || '',
        mediaId: input.existingMediaId,
        rawResponse: { mock: true, idempotent: true },
      };
    }
    this.calls += 1; // container create
    const containerId =
      input.existingContainerId || `mock_container_${input.publicationId}`;
    if (input.onContainerCreated) {
      await input.onContainerCreated(containerId);
    }
    this.calls += 1; // media_publish
    const mediaId = `mock_media_${Date.now()}`;
    return {
      containerId,
      mediaId,
      permalink: `https://www.instagram.com/p/mock_${input.publicationId}/`,
      rawResponse: {
        mock: true,
        publicationId: input.publicationId,
        contentId: input.contentId,
        imageCount: input.imageUrls.length,
        note: 'No real Instagram API call was made',
      },
    };
  }
}
