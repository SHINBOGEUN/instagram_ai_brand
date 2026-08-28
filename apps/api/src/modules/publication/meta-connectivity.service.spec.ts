import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../security/token-crypto.service';
import {
  formatInstagramConnectionPanel,
  formatInstagramPreflightReport,
} from './instagram-preflight-report';
import { InstagramGraphClient } from './instagram/instagram-graph.client';
import { MetaConnectivityService } from './meta-connectivity.service';
import { PublicImageUrlPreflightService } from './public-image-url-preflight.service';

describe('MetaConnectivityService Phase 12', () => {
  function makeConfig(map: Record<string, unknown>) {
    return {
      get: (k: string) => map[k],
    } as ConfigService;
  }

  function build(
    map: Record<string, unknown>,
    fetchImpl?: typeof fetch,
  ) {
    const config = makeConfig(map);
    const crypto = new TokenCryptoService(config);
    const client = new InstagramGraphClient(fetchImpl ?? (async () => new Response('{}')));
    const images = new PublicImageUrlPreflightService(
      config,
      fetchImpl ?? (async () => new Response('{}')),
    );
    return new MetaConnectivityService(config, crypto, client, images);
  }

  it('formats reports without token values', () => {
    const text = formatInstagramPreflightReport({
      checks: {
        instagramAccount: 'FAIL',
        professionalAccount: 'FAIL',
        businessAccountId: 'FAIL',
        accessToken: 'FAIL',
        requiredPermissions: 'FAIL',
        publicHttpsImageUrl: 'FAIL',
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
        duplicateProtection: 'PASS',
      },
      graphMediaCalls: 0,
      graphMediaPublishCalls: 0,
      readyForRealPublish: false,
    });
    expect(text).toContain('INSTAGRAM_PREFLIGHT');
    expect(text).toContain('Access Token');
    expect(text).toContain('READY_FOR_REAL_PUBLISH: NO');
    expect(text).not.toMatch(/EAA|access_token=/i);

    const panel = formatInstagramConnectionPanel({
      checks: {
        instagramAccount: 'PASS',
        professionalAccount: 'PASS',
        businessAccountId: 'PASS',
        accessToken: 'PASS',
        requiredPermissions: 'PASS',
        publicHttpsImageUrl: 'PASS',
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
        duplicateProtection: 'PASS',
      },
      readyForTestPublish: true,
    });
    expect(panel).toContain('Instagram Connection');
    expect(panel).toContain('READY FOR TEST PUBLISH: YES');
  });

  it('credentials missing → FAIL and zero media calls', async () => {
    const fetches: string[] = [];
    const svc = build(
      {
        'instagram.publisher': 'mock',
        'instagram.allowRealPublish': false,
        'instagram.accessToken': '',
        'instagram.businessAccountId': '',
        'storage.driver': 'local',
        'storage.publicBaseUrl': 'http://localhost:3001/api/v1/assets',
        tokenEncryptionKey: 'a'.repeat(64),
      },
      async (url) => {
        fetches.push(String(url));
        return new Response('{}');
      },
    );
    const result = await svc.run({
      publication: {
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
      },
    });
    expect(fetches).toHaveLength(0);
    expect(result.checks.accessToken).toBe('FAIL');
    expect(result.checks.businessAccountId).toBe('FAIL');
    expect(result.graphMediaCalls).toBe(0);
    expect(result.graphMediaPublishCalls).toBe(0);
    expect(result.readyForRealPublish).toBe(false);
  });

  it('invalid token → FAIL; media endpoints never called', async () => {
    const paths: string[] = [];
    const svc = build(
      {
        'instagram.publisher': 'graph',
        'instagram.allowRealPublish': true,
        'instagram.accessToken': 'bad-token',
        'instagram.businessAccountId': '17841400000000000',
        'instagram.graphApiVersion': 'v21.0',
        'instagram.graphBaseUrl': 'https://graph.facebook.com',
        'storage.driver': 'local',
        'storage.publicBaseUrl': 'https://cdn.example.com/assets',
        tokenEncryptionKey: 'a'.repeat(64),
      },
      async (url) => {
        const u = new URL(String(url));
        paths.push(u.pathname);
        return new Response(
          JSON.stringify({ error: { message: 'Invalid OAuth access token', code: 190 } }),
          { status: 400 },
        );
      },
    );
    const result = await svc.run({
      publication: {
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
      },
    });
    expect(result.checks.accessToken).toBe('FAIL');
    expect(result.graphMediaCalls).toBe(0);
    expect(result.graphMediaPublishCalls).toBe(0);
    expect(paths.some((p) => /\/media\/?$/.test(p))).toBe(false);
    expect(JSON.stringify(result.details)).not.toMatch(/bad-token/);
  });

  it('permission insufficient → FAIL Permissions', async () => {
    const svc = build(
      {
        'instagram.publisher': 'graph',
        'instagram.allowRealPublish': true,
        'instagram.accessToken': 'tok',
        'instagram.businessAccountId': '17841400000000000',
        'instagram.appId': 'app',
        'instagram.appSecret': 'secret',
        'instagram.graphApiVersion': 'v21.0',
        'instagram.graphBaseUrl': 'https://graph.facebook.com',
        'storage.publicBaseUrl': 'https://cdn.example.com/assets',
        tokenEncryptionKey: 'a'.repeat(64),
      },
      async (url) => {
        const u = new URL(String(url));
        if (u.pathname.endsWith('/17841400000000000')) {
          return new Response(
            JSON.stringify({
              id: '17841400000000000',
              username: 'x',
              account_type: 'BUSINESS',
            }),
            { status: 200 },
          );
        }
        if (u.pathname.includes('content_publishing_limit')) {
          return new Response(
            JSON.stringify({ error: { message: 'permission denied', code: 10 } }),
            { status: 403 },
          );
        }
        if (u.pathname.includes('debug_token')) {
          return new Response(
            JSON.stringify({
              data: { is_valid: true, scopes: ['public_profile'] },
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 404 });
      },
    );
    const result = await svc.run({
      publication: {
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
      },
    });
    expect(result.checks.requiredPermissions).toBe('FAIL');
    expect(result.graphMediaCalls).toBe(0);
    expect(result.graphMediaPublishCalls).toBe(0);
  });

  it('happy read-only path can PASS without media calls', async () => {
    const png = Buffer.alloc(100);
    png[0] = 0x89;
    png[1] = 0x50;
    png[2] = 0x4e;
    png[3] = 0x47;
    png[4] = 0x0d;
    png[5] = 0x0a;
    png[6] = 0x1a;
    png[7] = 0x0a;
    // IHDR chunk at offset 8: length(4)+type(4)+data
    png.writeUInt32BE(13, 8);
    png.write('IHDR', 12);
    png.writeUInt32BE(1080, 16);
    png.writeUInt32BE(1080, 20);

    const svc = build(
      {
        'instagram.publisher': 'graph',
        'instagram.allowRealPublish': true,
        'instagram.accessToken': 'tok',
        'instagram.businessAccountId': '17841400000000000',
        'instagram.appId': 'app',
        'instagram.appSecret': 'secret',
        'instagram.graphApiVersion': 'v21.0',
        'instagram.graphBaseUrl': 'https://graph.facebook.com',
        'storage.publicBaseUrl': 'https://cdn.example.com/assets',
        'image.outputWidth': 1080,
        'image.outputHeight': 1080,
        'image.maxImageBytes': 20_000_000,
        tokenEncryptionKey: 'a'.repeat(64),
      },
      async (url) => {
        const u = new URL(String(url));
        if (u.hostname === 'cdn.example.com') {
          return new Response(png, {
            status: 200,
            headers: { 'content-type': 'image/png' },
          });
        }
        if (u.pathname.endsWith('/17841400000000000')) {
          return new Response(
            JSON.stringify({
              id: '17841400000000000',
              username: 'brand_test',
              account_type: 'BUSINESS',
            }),
            { status: 200 },
          );
        }
        if (u.pathname.includes('content_publishing_limit')) {
          return new Response(
            JSON.stringify({ data: [{ quota_usage: 0 }] }),
            { status: 200 },
          );
        }
        if (u.pathname.includes('debug_token')) {
          return new Response(
            JSON.stringify({
              data: {
                is_valid: true,
                scopes: ['instagram_basic', 'instagram_content_publish'],
              },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ error: { message: 'unexpected' } }), {
          status: 400,
        });
      },
    );

    const result = await svc.run({
      publication: {
        imageFormat: 'PASS',
        imageSize: 'PASS',
        approvalSnapshot: 'PASS',
        caption: 'PASS',
        aiGeneratedLabel: 'PASS',
      },
      sampleImageUrl: 'https://cdn.example.com/assets/public/ig-media/sample.png',
    });

    expect(result.liveMetaCalled).toBe(true);
    expect(result.imageProbePerformed).toBe(true);
    expect(result.graphMediaCalls).toBe(0);
    expect(result.graphMediaPublishCalls).toBe(0);
    expect(result.checks.instagramAccount).toBe('PASS');
    expect(result.checks.publicHttpsImageUrl).toBe('PASS');
    expect(result.readyForRealPublish).toBe(true);
    expect(result.reportText).toContain('READY_FOR_REAL_PUBLISH: YES');
  });
});
