import { ConfigService } from '@nestjs/config';
import { FluxImageProvider } from './flux-image.provider';
import { GeminiImageProvider } from './gemini-image.provider';
import { ImageProviderFactory } from './image-provider.factory';
import { MockImageProvider } from './mock-image.provider';
import { OpenAiImageProvider } from './openai-image.provider';

describe('ImageProviderFactory', () => {
  const config = {
    get: jest.fn((key: string, fallback?: unknown) => {
      if (key === 'image.provider') return 'gemini';
      return fallback;
    }),
  } as unknown as ConfigService;

  const gemini = { name: 'gemini' } as GeminiImageProvider;
  const openai = { name: 'openai' } as OpenAiImageProvider;
  const flux = { name: 'flux' } as FluxImageProvider;
  const mock = { name: 'mock' } as MockImageProvider;

  const factory = new ImageProviderFactory(
    config,
    gemini,
    openai,
    flux,
    mock,
  );

  it('returns FluxImageProvider when IMAGE_PROVIDER=flux', () => {
    expect(factory.getProvider('flux').name).toBe('flux');
  });

  it('returns GeminiImageProvider when IMAGE_PROVIDER=gemini', () => {
    expect(factory.getProvider('gemini').name).toBe('gemini');
  });

  it('returns MockImageProvider when IMAGE_PROVIDER=mock', () => {
    expect(factory.getProvider('mock').name).toBe('mock');
  });
});
