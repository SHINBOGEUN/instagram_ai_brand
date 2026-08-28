import { MockImageProvider } from '../../providers/image/mock-image.provider';

describe('MockImageProvider', () => {
  it('returns a PNG payload without external API', async () => {
    const provider = new MockImageProvider();
    const result = await provider.generate({ prompt: 'test prompt' });
    expect(result.provider).toBe('mock');
    expect(result.imageBase64).toBeTruthy();
    expect(result.mimeType).toBe('image/png');
  });
});
