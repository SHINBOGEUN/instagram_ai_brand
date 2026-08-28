import { assertSafePublicHttpUrl } from './url-safety';

const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 2_000_000;

/**
 * GET a public http(s) URL while validating every redirect hop against SSRF rules.
 * Does not follow redirects automatically — each Location is re-checked.
 */
export async function fetchSafePublicUrl(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    maxRedirects?: number;
    maxBytes?: number;
    headers?: Record<string, string>;
    fieldLabel?: string;
  },
): Promise<{ finalUrl: string; bodyText: string; contentType: string | null }> {
  const timeoutMs = options?.timeoutMs ?? 30000;
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const fieldLabel = options?.fieldLabel ?? 'URL';

  let current = assertSafePublicHttpUrl(rawUrl, fieldLabel).toString();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
          ...(options?.headers ?? {}),
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error(`${fieldLabel} redirect missing Location header`);
      }
      const next = new URL(location, current).toString();
      assertSafePublicHttpUrl(next, `${fieldLabel} redirect`);
      current = next;
      continue;
    }

    if (!response.ok) {
      throw new Error(`${fieldLabel} fetch failed: HTTP ${response.status}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      throw new Error(`${fieldLabel} response exceeds ${maxBytes} bytes`);
    }

    return {
      finalUrl: current,
      bodyText: buffer.toString('utf8'),
      contentType: response.headers.get('content-type'),
    };
  }

  throw new Error(`${fieldLabel} exceeded max redirects (${maxRedirects})`);
}
