import { ConfigService } from '@nestjs/config';
import { PublicImageUrlPreflightService } from './public-image-url-preflight.service';

function makePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(33);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12);
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe('PublicImageUrlPreflightService Phase 12', () => {
  const config = {
    get: (k: string) => {
      if (k === 'image.outputWidth') return 1080;
      if (k === 'image.outputHeight') return 1080;
      if (k === 'image.maxImageBytes') return 5_000_000;
      return undefined;
    },
  } as ConfigService;

  it('HTTP image URL → FAIL', async () => {
    const svc = new PublicImageUrlPreflightService(config);
    const res = await svc.probe('http://cdn.example.com/a.png');
    expect(res.publicHttpsImageUrl).toBe('FAIL');
    expect(res.https).toBe('FAIL');
  });

  it('localhost image URL → FAIL (SSRF)', async () => {
    const svc = new PublicImageUrlPreflightService(config);
    const res = await svc.probe('https://localhost:3001/a.png');
    expect(res.ok).toBe(false);
    expect(res.detail).toMatch(/localhost|internal/i);
  });

  it('private IP image URL → FAIL', async () => {
    const svc = new PublicImageUrlPreflightService(config);
    const res = await svc.probe('https://192.168.1.10/a.png');
    expect(res.ok).toBe(false);
    expect(res.detail).toMatch(/private|reserved/i);
  });

  it('HTTPS public image → PASS', async () => {
    const png = makePng(1080, 1080);
    const svc = new PublicImageUrlPreflightService(
      config,
      async () =>
        new Response(png, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
    );
    const res = await svc.probe('https://cdn.example.com/x.png');
    expect(res.https).toBe('PASS');
    expect(res.httpStatusOk).toBe('PASS');
    expect(res.publicHttpsImageUrl).toBe('PASS');
    expect(res.imageFormat).toBe('PASS');
    expect(res.imageSize).toBe('PASS');
    expect(res.ok).toBe(true);
  });

  it('redirect to private IP → FAIL (SSRF)', async () => {
    const svc = new PublicImageUrlPreflightService(
      config,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://127.0.0.1/secret.png' },
        }),
    );
    const res = await svc.probe('https://cdn.example.com/start.png');
    expect(res.ok).toBe(false);
    expect(res.detail).toMatch(/localhost|internal|private/i);
  });
});
