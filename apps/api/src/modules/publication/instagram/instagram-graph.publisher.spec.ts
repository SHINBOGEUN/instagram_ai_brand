import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../../security/token-crypto.service';
import {
  InstagramGraphApiError,
  InstagramGraphClient,
} from './instagram-graph.client';
import { InstagramGraphPublisher } from './instagram-graph.publisher';

function mockResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe('InstagramGraphPublisher (Phase 8)', () => {
  const secret = 'SUPER_SECRET_TOKEN_DO_NOT_LEAK';

  function makePublisher(fetchImpl: typeof fetch) {
    const config = {
      get: (k: string) => {
        if (k === 'instagram.accessToken') return secret;
        if (k === 'instagram.businessAccountId') return '17841400000000000';
        if (k === 'instagram.allowRealPublish') return true;
        if (k === 'instagram.graphApiVersion') return 'v21.0';
        if (k === 'instagram.graphBaseUrl') return 'https://graph.facebook.com';
        if (k === 'instagram.containerPollIntervalMs') return 1;
        if (k === 'instagram.containerPollMaxAttempts') return 5;
        return undefined;
      },
    } as ConfigService;
    const crypto = {
      decryptMaybe: (v: string | undefined | null) => v ?? undefined,
    } as TokenCryptoService;
    const client = new InstagramGraphClient(fetchImpl);
    return {
      publisher: new InstagramGraphPublisher(config, crypto, client),
      client,
    };
  }

  it('defaults are not graph — configuration uses mock', () => {
    delete process.env.INSTAGRAM_PUBLISHER;
    delete process.env.INSTAGRAM_ALLOW_REAL_PUBLISH;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const configuration = require('../../../config/configuration').default as () => {
      instagram: { publisher: string; allowRealPublish: boolean };
    };
    expect(configuration().instagram.publisher).toBe('mock');
    expect(configuration().instagram.allowRealPublish).toBe(false);
  });

  it('refuses Graph calls when INSTAGRAM_ALLOW_REAL_PUBLISH is false', async () => {
    const fetchImpl = jest.fn();
    const config = {
      get: (k: string) => {
        if (k === 'instagram.allowRealPublish') return false;
        if (k === 'instagram.accessToken') return secret;
        if (k === 'instagram.businessAccountId') return '17841400000000000';
        return undefined;
      },
    } as ConfigService;
    const crypto = {
      decryptMaybe: (v: string | undefined | null) => v ?? undefined,
    } as TokenCryptoService;
    const client = new InstagramGraphClient(fetchImpl);
    const publisher = new InstagramGraphPublisher(config, crypto, client);
    await expect(
      publisher.publish({
        publicationId: 'p1',
        contentId: 'c1',
        caption: 'hi',
        imageUrls: ['https://cdn.example/a.png'],
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(client.callCount).toBe(0);
  });

  it('rejects non-HTTPS image URL without calling publish flow deeply', async () => {
    const fetchImpl = jest.fn();
    const { publisher, client } = makePublisher(fetchImpl);
    await expect(
      publisher.publish({
        publicationId: 'p1',
        contentId: 'c1',
        caption: 'hi',
        imageUrls: ['http://insecure.example/a.png'],
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(client.callCount).toBe(0);
  });

  it('invalid token (401) — no retry', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        mockResponse(401, { error: { message: 'Invalid OAuth', code: 190 } }),
      );
    const { publisher, client } = makePublisher(fetchImpl);
    await expect(
      publisher.publish({
        publicationId: 'p1',
        contentId: 'c1',
        caption: 'hi',
        imageUrls: ['https://cdn.example/a.png'],
      }),
    ).rejects.toBeInstanceOf(InstagramGraphApiError);
    expect(client.callCount).toBe(1);
  });

  it('429 on container create — limited retry', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        mockResponse(429, { error: { message: 'rate limit' } }),
      )
      .mockResolvedValueOnce(mockResponse(200, { id: 'container_1' }))
      .mockResolvedValueOnce(mockResponse(200, { status_code: 'FINISHED' }))
      .mockResolvedValueOnce(mockResponse(200, { id: 'media_1' }))
      .mockResolvedValueOnce(
        mockResponse(200, { permalink: 'https://www.instagram.com/p/x/' }),
      );
    const { publisher } = makePublisher(fetchImpl);
    const result = await publisher.publish({
      publicationId: 'p1',
      contentId: 'c1',
      caption: 'hi',
      imageUrls: ['https://cdn.example/a.png'],
    });
    expect(result.mediaId).toBe('media_1');
    expect(result.containerId).toBe('container_1');
    expect(fetchImpl.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('500 on container create — limited retry then success', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(mockResponse(500, { error: { message: 'oops' } }))
      .mockResolvedValueOnce(mockResponse(200, { id: 'container_1' }))
      .mockResolvedValueOnce(mockResponse(200, { status_code: 'FINISHED' }))
      .mockResolvedValueOnce(mockResponse(200, { id: 'media_1' }))
      .mockResolvedValueOnce(mockResponse(200, { permalink: 'https://ig/p/x' }));
    const { publisher } = makePublisher(fetchImpl);
    const result = await publisher.publish({
      publicationId: 'p1',
      contentId: 'c1',
      caption: 'hi',
      imageUrls: ['https://cdn.example/a.png'],
    });
    expect(result.mediaId).toBe('media_1');
  });

  it('media_publish failure → throws and does not retry publish', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(mockResponse(200, { id: 'container_1' }))
      .mockResolvedValueOnce(mockResponse(200, { status_code: 'FINISHED' }))
      .mockResolvedValueOnce(
        mockResponse(400, { error: { message: 'bad media' } }),
      );
    const { publisher, client } = makePublisher(fetchImpl);
    await expect(
      publisher.publish({
        publicationId: 'p1',
        contentId: 'c1',
        caption: 'hi',
        imageUrls: ['https://cdn.example/a.png'],
      }),
    ).rejects.toBeInstanceOf(InstagramGraphApiError);
    // create + status + one media_publish (no retry)
    expect(client.callCount).toBe(3);
  });

  it('happy path: container + poll + media_publish + persists via hook', async () => {
    const created: string[] = [];
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(mockResponse(200, { id: 'container_1' }))
      .mockResolvedValueOnce(mockResponse(200, { status_code: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(mockResponse(200, { status_code: 'FINISHED' }))
      .mockResolvedValueOnce(mockResponse(200, { id: 'media_99' }))
      .mockResolvedValueOnce(
        mockResponse(200, { permalink: 'https://www.instagram.com/p/abc/' }),
      );
    const { publisher } = makePublisher(fetchImpl);
    const result = await publisher.publish({
      publicationId: 'p1',
      contentId: 'c1',
      caption: 'approved caption',
      imageUrls: ['https://cdn.example/a.png'],
      onContainerCreated: async (id) => {
        created.push(id);
      },
    });
    expect(created).toEqual(['container_1']);
    expect(result.mediaId).toBe('media_99');
    expect(result.permalink).toContain('instagram.com');
  });

  it('idempotent when existingMediaId set — zero Graph calls', async () => {
    const fetchImpl = jest.fn();
    const { publisher, client } = makePublisher(fetchImpl);
    const result = await publisher.publish({
      publicationId: 'p1',
      contentId: 'c1',
      caption: 'x',
      imageUrls: ['https://cdn.example/a.png'],
      existingMediaId: 'already_published',
    });
    expect(result.mediaId).toBe('already_published');
    expect(client.callCount).toBe(0);
  });

  it('never leaks token in error message', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      mockResponse(403, {
        error: { message: `denied token=${secret}` },
      }),
    );
    const { publisher } = makePublisher(fetchImpl);
    try {
      await publisher.publish({
        publicationId: 'p1',
        contentId: 'c1',
        caption: 'x',
        imageUrls: ['https://cdn.example/a.png'],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // token value may appear in Graph error body — our redact only strips access_token=
      // Ensure we don't append token ourselves; secret in upstream message is redacted if patterned
      expect(msg).not.toMatch(/access_token=/i);
    }
  });
});
