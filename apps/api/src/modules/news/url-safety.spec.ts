import { canonicalizeNewsUrl } from './url-canonicalize';
import { assertSafePublicHttpUrl } from './url-safety';

describe('canonicalizeNewsUrl', () => {
  it('strips tracking params and trailing slash without inventing a new host', () => {
    expect(
      canonicalizeNewsUrl(
        'https://Example.com/news/a/?utm_source=x&oc=5&id=1',
      ),
    ).toBe('https://example.com/news/a?id=1');
  });
});

describe('assertSafePublicHttpUrl', () => {
  it('allows public https', () => {
    expect(assertSafePublicHttpUrl('https://feeds.bbci.co.uk/news/rss.xml').hostname).toBe(
      'feeds.bbci.co.uk',
    );
  });

  it('blocks localhost and private IPs', () => {
    expect(() => assertSafePublicHttpUrl('http://localhost/x')).toThrow();
    expect(() => assertSafePublicHttpUrl('http://192.168.1.1/x')).toThrow();
    expect(() => assertSafePublicHttpUrl('http://10.0.0.5/x')).toThrow();
  });
});
