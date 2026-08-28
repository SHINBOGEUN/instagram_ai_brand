/**
 * SSRF-oriented public URL checks (shared by news feeds + Instagram image probe).
 */

export function assertSafePublicHttpUrl(
  raw: string,
  fieldLabel = 'URL',
): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`Invalid ${fieldLabel}`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${fieldLabel} must use http or https`);
  }

  assertHostNotPrivate(url.hostname, fieldLabel);
  return url;
}

/** Instagram Graph image_url requires https:// on a publicly reachable host. */
export function assertSafePublicHttpsUrl(
  raw: string,
  fieldLabel = 'URL',
): URL {
  const url = assertSafePublicHttpUrl(raw, fieldLabel);
  if (url.protocol !== 'https:') {
    throw new Error(`${fieldLabel} must use https`);
  }
  return url;
}

export function assertHostNotPrivate(hostname: string, fieldLabel = 'URL'): void {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error(`${fieldLabel} must not target localhost/internal hosts`);
  }

  if (isPrivateOrReservedIp(host)) {
    throw new Error(`${fieldLabel} must not target private/reserved IP ranges`);
  }
}

function isPrivateOrReservedIp(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (m) {
    const parts = m.slice(1).map((p) => Number(p));
    if (parts.some((n) => n > 255)) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (host.includes(':')) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80')
    ) {
      return true;
    }
  }

  return false;
}
