import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../../security/token-crypto.service';
import {
  InstagramGraphApiError,
  InstagramGraphClient,
} from './instagram-graph.client';
import {
  InstagramPublisher,
  InstagramPublishInput,
  InstagramPublishResult,
} from './instagram-publisher.interface';

/**
 * Real Instagram Graph Content Publishing API.
 * Enabled only when INSTAGRAM_PUBLISHER=graph.
 * Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing
 */
@Injectable()
export class InstagramGraphPublisher implements InstagramPublisher {
  private readonly logger = new Logger(InstagramGraphPublisher.name);

  constructor(
    private readonly config: ConfigService,
    private readonly crypto: TokenCryptoService,
    private readonly client: InstagramGraphClient,
  ) {}

  get callCount(): number {
    return this.client.callCount;
  }

  resetCallCount(): void {
    this.client.resetCallCount();
  }

  async publish(input: InstagramPublishInput): Promise<InstagramPublishResult> {
    const allowReal =
      this.config.get<boolean>('instagram.allowRealPublish') === true;
    if (!allowReal) {
      this.logger.warn(
        'InstagramGraphPublisher refused: INSTAGRAM_ALLOW_REAL_PUBLISH is not true (Phase 9 gate)',
      );
      throw new ServiceUnavailableException(
        'Real Instagram publish is locked. Set INSTAGRAM_PUBLISHER=graph AND INSTAGRAM_ALLOW_REAL_PUBLISH=true only after explicit operator approval. Default remains blocked.',
      );
    }

    const igUserId = this.config.get<string>('instagram.businessAccountId');
    const tokenRaw = this.config.get<string>('instagram.accessToken');
    const token = this.crypto.decryptMaybe(tokenRaw);

    if (!igUserId?.trim()) {
      throw new ServiceUnavailableException(
        'INSTAGRAM_BUSINESS_ACCOUNT_ID is not configured',
      );
    }
    if (!token?.trim()) {
      throw new ServiceUnavailableException(
        'INSTAGRAM_ACCESS_TOKEN is not configured',
      );
    }

    for (const url of input.imageUrls) {
      if (!/^https:\/\//i.test(url)) {
        throw new ServiceUnavailableException(
          'Instagram Graph requires HTTPS image_url for each RENDERED asset',
        );
      }
    }
    if (input.imageUrls.length === 0) {
      throw new ServiceUnavailableException('No public image URLs to publish');
    }

    // Idempotency: already published media
    if (input.existingMediaId) {
      this.logger.log(
        `Idempotent publish: existing media id present for ${input.publicationId}`,
      );
      return {
        containerId: input.existingContainerId || '',
        mediaId: input.existingMediaId,
        rawResponse: { idempotent: true, mediaId: input.existingMediaId },
        permalink: undefined,
      };
    }

    const version =
      this.config.get<string>('instagram.graphApiVersion') ?? 'v21.0';
    const base =
      this.config.get<string>('instagram.graphBaseUrl') ??
      'https://graph.facebook.com';

    let containerId = input.existingContainerId || '';

    if (containerId) {
      const status = await this.pollContainerStatus(
        base,
        version,
        containerId,
        token,
      );
      if (status === 'PUBLISHED') {
        // Container already published — avoid duplicate media_publish
        throw new ServiceUnavailableException(
          'Container already PUBLISHED on Instagram; set publication to PUBLISHED manually if DB drifted',
        );
      }
      if (status === 'ERROR' || status === 'EXPIRED') {
        this.logger.warn(
          `Existing container ${containerId} status=${status}; creating a new container`,
        );
        containerId = '';
      } else if (status !== 'FINISHED') {
        // still IN_PROGRESS — wait
        await this.waitUntilFinished(base, version, containerId, token);
      }
    }

    if (!containerId) {
      containerId = await this.createContainer(
        base,
        version,
        igUserId,
        token,
        input,
      );
      if (input.onContainerCreated) {
        await input.onContainerCreated(containerId);
      }
      await this.waitUntilFinished(base, version, containerId, token);
    } else if (input.onContainerCreated) {
      await input.onContainerCreated(containerId);
    }

    // media_publish — NO automatic retry (duplicate risk)
    const mediaId = await this.mediaPublish(
      base,
      version,
      igUserId,
      token,
      containerId,
    );

    let permalink: string | undefined;
    try {
      permalink = await this.fetchPermalink(base, version, mediaId, token);
    } catch {
      permalink = undefined;
    }

    return {
      containerId,
      mediaId,
      permalink,
      rawResponse: {
        mock: false,
        publicationId: input.publicationId,
        contentId: input.contentId,
        imageCount: input.imageUrls.length,
      },
    };
  }

  private graphUrl(
    base: string,
    version: string,
    path: string,
    params: Record<string, string>,
  ): string {
    const u = new URL(`${base.replace(/\/$/, '')}/${version}/${path}`);
    for (const [k, v] of Object.entries(params)) {
      u.searchParams.set(k, v);
    }
    return u.toString();
  }

  private async createContainer(
    base: string,
    version: string,
    igUserId: string,
    token: string,
    input: InstagramPublishInput,
  ): Promise<string> {
    if (input.imageUrls.length === 1) {
      const url = this.graphUrl(base, version, `${igUserId}/media`, {
        image_url: input.imageUrls[0],
        caption: input.caption,
        access_token: token,
      });
      const res = await this.client.request(
        url,
        { method: 'POST' },
        { allowRetry: true, maxRetries: 1, label: 'create_media_container' },
      );
      const id = String(res.json.id ?? '');
      if (!id) throw new InstagramGraphApiError('No container id returned', 500);
      return id;
    }

    // Carousel: children then parent
    const children: string[] = [];
    for (const imageUrl of input.imageUrls) {
      const childUrl = this.graphUrl(base, version, `${igUserId}/media`, {
        image_url: imageUrl,
        is_carousel_item: 'true',
        access_token: token,
      });
      const child = await this.client.request(
        childUrl,
        { method: 'POST' },
        { allowRetry: true, maxRetries: 1, label: 'create_carousel_item' },
      );
      const childId = String(child.json.id ?? '');
      if (!childId) {
        throw new InstagramGraphApiError('No carousel child id', 500);
      }
      children.push(childId);
    }

    const parentUrl = this.graphUrl(base, version, `${igUserId}/media`, {
      media_type: 'CAROUSEL',
      children: children.join(','),
      caption: input.caption,
      access_token: token,
    });
    const parent = await this.client.request(
      parentUrl,
      { method: 'POST' },
      { allowRetry: true, maxRetries: 1, label: 'create_carousel_container' },
    );
    const id = String(parent.json.id ?? '');
    if (!id) throw new InstagramGraphApiError('No carousel container id', 500);
    return id;
  }

  private async pollContainerStatus(
    base: string,
    version: string,
    containerId: string,
    token: string,
  ): Promise<string> {
    const url = this.graphUrl(base, version, containerId, {
      fields: 'status_code',
      access_token: token,
    });
    const res = await this.client.request(
      url,
      { method: 'GET' },
      { allowRetry: true, maxRetries: 1, label: 'container_status' },
    );
    return String(res.json.status_code ?? 'IN_PROGRESS');
  }

  private async waitUntilFinished(
    base: string,
    version: string,
    containerId: string,
    token: string,
  ): Promise<void> {
    const max =
      this.config.get<number>('instagram.containerPollMaxAttempts') ?? 20;
    const interval =
      this.config.get<number>('instagram.containerPollIntervalMs') ?? 2000;

    for (let i = 0; i < max; i++) {
      const status = await this.pollContainerStatus(
        base,
        version,
        containerId,
        token,
      );
      if (status === 'FINISHED') return;
      if (status === 'ERROR' || status === 'EXPIRED') {
        throw new InstagramGraphApiError(
          `Container status ${status}`,
          400,
          undefined,
          false,
        );
      }
      if (status === 'PUBLISHED') return;
      await new Promise((r) => setTimeout(r, interval));
    }
    throw new InstagramGraphApiError(
      'Container not FINISHED before poll timeout',
      504,
      undefined,
      true,
    );
  }

  private async mediaPublish(
    base: string,
    version: string,
    igUserId: string,
    token: string,
    containerId: string,
  ): Promise<string> {
    const url = this.graphUrl(base, version, `${igUserId}/media_publish`, {
      creation_id: containerId,
      access_token: token,
    });
    // Critical: no automatic retry
    const res = await this.client.request(
      url,
      { method: 'POST' },
      { allowRetry: false, maxRetries: 0, label: 'media_publish' },
    );
    const mediaId = String(res.json.id ?? '');
    if (!mediaId) {
      throw new InstagramGraphApiError('media_publish returned no id', 500);
    }
    return mediaId;
  }

  private async fetchPermalink(
    base: string,
    version: string,
    mediaId: string,
    token: string,
  ): Promise<string | undefined> {
    const url = this.graphUrl(base, version, mediaId, {
      fields: 'permalink',
      access_token: token,
    });
    const res = await this.client.request(
      url,
      { method: 'GET' },
      { allowRetry: true, maxRetries: 0, label: 'permalink' },
    );
    return typeof res.json.permalink === 'string'
      ? res.json.permalink
      : undefined;
  }
}
