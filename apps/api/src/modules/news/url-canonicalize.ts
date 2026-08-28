/**
 * Normalize URLs for dedupe without destroying the display/attribution URL.
 * Returns a canonical form used only for uniqueness checks.
 */
export function canonicalizeNewsUrl(raw: string): string {
  const url = new URL(raw.trim());
  url.hash = '';
  url.protocol = url.protocol.toLowerCase();
  url.hostname = url.hostname.toLowerCase();

  // Drop common tracking params; keep substantive query keys.
  const drop = new Set([
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
    'utm_id',
    'fbclid',
    'gclid',
    'mc_cid',
    'mc_eid',
    'oc',
    'at_medium',
    'at_campaign',
    'at_custom1',
    'at_custom2',
    'at_custom3',
  ]);
  const kept: string[] = [];
  url.searchParams.forEach((value, key) => {
    if (!drop.has(key.toLowerCase())) {
      kept.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
    }
  });
  kept.sort();
  url.search = kept.length ? `?${kept.join('&')}` : '';

  // Normalize trailing slash on path (except root)
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.replace(/\/+$/, '');
  }

  return url.toString();
}
