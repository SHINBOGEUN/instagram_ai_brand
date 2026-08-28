import { ConfigService } from '@nestjs/config';
import { GeminiImageProvider } from './gemini-image.provider';

const mockFetch = jest.fn();

describe('GeminiImageProvider retry', () => {
  const config = {
    get: jest.fn((key: string, fallback?: unknown) => {
      if (key === 'image.googleApiKey') return 'test-key';
      if (key === 'image.model') return 'gemini-3.1-flash-image';
      if (key === 'image.outputWidth') return 1080;
      if (key === 'image.outputHeight') return 1080;
      if (key === 'image.requestTimeoutMs') return 120000;
      return fallback;
    }),
  } as unknown as ConfigService;

  const provider = new GeminiImageProvider(config);

  beforeEach(() => {
    mockFetch.mockReset();
    global.fetch = mockFetch as typeof fetch;
  });

  it('retries once on HTTP 429 then succeeds', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: { message: 'rate limit' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'image/png',
                      data: Buffer.from('img').toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        }),
      });

    const result = await provider.generate({ prompt: 'test prompt' });
    expect(result.imageBase64).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry on HTTP 401', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: 'API key invalid' } }),
    });

    await expect(provider.generate({ prompt: 'test' })).rejects.toThrow(
      'API key invalid',
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('retries once on HTTP 500 then fails', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: { message: 'server error' } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: { message: 'server error' } }),
      });

    await expect(provider.generate({ prompt: 'test' })).rejects.toThrow(
      'server error',
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
