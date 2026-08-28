import { ConfigService } from '@nestjs/config';
import { FluxImageProvider } from './flux-image.provider';

const mockFetch = jest.fn();

describe('FluxImageProvider', () => {
  const config = {
    get: jest.fn((key: string, fallback?: unknown) => {
      if (key === 'image.fluxApiKey') return 'test-flux-key';
      if (key === 'image.fluxImageModel') return 'flux-2-pro';
      if (key === 'image.fluxApiBaseUrl') return 'https://api.bfl.ai';
      if (key === 'image.outputWidth') return 1080;
      if (key === 'image.outputHeight') return 1080;
      if (key === 'image.requestTimeoutMs') return 120000;
      return fallback;
    }),
  } as unknown as ConfigService;

  const provider = new FluxImageProvider(config);

  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );

  beforeEach(() => {
    mockFetch.mockReset();
    global.fetch = mockFetch as typeof fetch;
  });

  it('throws when FLUX_API_KEY is missing', async () => {
    const noKeyConfig = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'image.fluxApiKey') return undefined;
        return fallback;
      }),
    } as unknown as ConfigService;
    const p = new FluxImageProvider(noKeyConfig);
    await expect(p.generate({ prompt: 'test' })).rejects.toThrow(
      'FLUX_API_KEY is not set',
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('submits, polls Ready, downloads sample, returns base64', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'req-1',
          polling_url: 'https://api.bfl.ai/v1/get_result?id=req-1',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'Ready',
          result: { sample: 'https://delivery.us.bfl.ai/sample.jpg' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () =>
          tinyPng.buffer.slice(
            tinyPng.byteOffset,
            tinyPng.byteOffset + tinyPng.byteLength,
          ),
      });

    const result = await provider.generate({ prompt: 'city background' });
    expect(result.provider).toBe('flux');
    expect(result.model).toBe('flux-2-pro');
    expect(result.imageBase64).toBeTruthy();
    expect(result.imageUrl).toContain('delivery.us.bfl.ai');
    expect(mockFetch).toHaveBeenCalledTimes(3);

    const submitCall = mockFetch.mock.calls[0];
    expect(submitCall[0]).toBe('https://api.bfl.ai/v1/flux-2-pro');
    expect(submitCall[1].headers['x-key']).toBe('test-flux-key');
    const body = JSON.parse(submitCall[1].body as string);
    expect(body.prompt).toBe('city background');
    expect(body.width % 32).toBe(0);
    expect(body.height % 32).toBe(0);
  });

  it('retries once on HTTP 429 then succeeds', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ detail: 'rate limited' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'req-2',
          polling_url: 'https://api.bfl.ai/v1/get_result?id=req-2',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'Ready',
          result: { sample: 'https://delivery.us.bfl.ai/ok.jpg' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () =>
          tinyPng.buffer.slice(
            tinyPng.byteOffset,
            tinyPng.byteOffset + tinyPng.byteLength,
          ),
      });

    const result = await provider.generate({ prompt: 'retry me' });
    expect(result.imageBase64).toBeTruthy();
    // 1 failed submit + 1 success submit + poll + download
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it('does not retry on HTTP 401', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'invalid api key' }),
    });

    await expect(provider.generate({ prompt: 'auth' })).rejects.toThrow(
      /invalid api key|FLUX/i,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('does not retry on HTTP 403', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ message: 'forbidden' }),
    });

    await expect(provider.generate({ prompt: 'forbidden' })).rejects.toThrow(
      /forbidden|FLUX/i,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('retries once on HTTP 500 then fails', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ detail: 'server error' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ detail: 'server error' }),
      });

    await expect(provider.generate({ prompt: 'boom' })).rejects.toThrow(
      'server error',
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('retries once on timeout then fails', async () => {
    const timeoutError = new Error('The operation was aborted');
    timeoutError.name = 'TimeoutError';
    mockFetch
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError);

    await expect(provider.generate({ prompt: 'slow' })).rejects.toThrow(
      /timeout|aborted|FLUX submit/i,
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed submit response without polling_url', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 'req-x' }),
    });

    await expect(provider.generate({ prompt: 'bad' })).rejects.toThrow(
      /polling_url/,
    );
  });
});
