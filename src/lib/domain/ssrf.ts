export interface SsrfValidationResult {
  ok: true;
  url: URL;
}

export interface SsrfValidationError {
  ok: false;
  reason: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

/**
 * Checks whether an IPv4 address string falls into loopback, RFC1918 private,
 * link-local / cloud metadata (169.254.0.0/16), CGNAT (100.64.0.0/10), or 0.0.0.0/8.
 */
export function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & AWS/GCP metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

/**
 * Checks whether a hostname/IP is a private, loopback, link-local, or IPv4-mapped IPv6 address.
 */
export function isPrivateIpv6(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === '::1' || h === '::' || h === '0:0:0:0:0:0:0:1') return true;
  if (h.startsWith('fc') || h.startsWith('fd')) return true; // Unique local fc00::/7
  if (h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (h.startsWith('::ffff:')) {
    const mapped = h.slice('::ffff:'.length);
    if (isPrivateIpv4(mapped)) return true;
  }
  return false;
}

/**
 * Validates a URL for server-side fetching:
 * - Only http: and https:
 * - Blocks credentials in URL
 * - Blocks loopback, RFC1918, link-local, cloud metadata (169.254.169.254), IPv6 local, and .local/.internal hostnames
 */
export function validateSafeExternalUrl(rawUrl: string): SsrfValidationResult | SsrfValidationError {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Blocked protocol "${parsed.protocol}". Only http and https are allowed.` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Credentials in URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { ok: false, reason: 'Missing hostname.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return { ok: false, reason: `Blocked local or internal host "${host}".` };
  }

  // Block raw integer IP encodings (e.g., http://2130706433) or hex IPs
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return { ok: false, reason: 'Numeric/hex IP hostnames are blocked.' };
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) && isPrivateIpv4(host)) {
    return { ok: false, reason: `Blocked private or metadata IPv4 address "${host}".` };
  }

  if (host.includes(':') && isPrivateIpv6(host)) {
    return { ok: false, reason: `Blocked private or loopback IPv6 address "${host}".` };
  }

  return { ok: true, url: parsed };
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  headers?: Record<string, string>;
}

/**
 * Fetches an external URL safely with SSRF checks (including redirect target checks),
 * strict timeout (default 6s), and byte-size cap (default 512 KB).
 */
export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ text: string; finalUrl: string; contentType: string }> {
  const timeoutMs = options.timeoutMs ?? 6000;
  const maxBytes = options.maxBytes ?? 512 * 1024;

  const check = validateSafeExternalUrl(rawUrl);
  if (!check.ok) {
    throw new Error(check.reason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(check.url.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SecondBrain2027-MetadataFetcher/1.0',
        Accept: 'text/html,application/xml,application/json,text/plain;q=0.8',
        ...options.headers,
      },
    });

    // Follow at most 1 safe redirect
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error('Redirect without location header.');
      const resolved = new URL(location, check.url).toString();
      const redirCheck = validateSafeExternalUrl(resolved);
      if (!redirCheck.ok) {
        throw new Error(`Blocked redirect: ${redirCheck.reason}`);
      }
      const res2 = await fetch(redirCheck.url.toString(), {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SecondBrain2027-MetadataFetcher/1.0',
          ...options.headers,
        },
      });
      if (!res2.ok) throw new Error(`Upstream HTTP ${res2.status}`);
      const text = await readBoundedText(res2, maxBytes);
      return {
        text,
        finalUrl: redirCheck.url.toString(),
        contentType: res2.headers.get('content-type') ?? '',
      };
    }

    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }

    const text = await readBoundedText(res, maxBytes);
    return {
      text,
      finalUrl: check.url.toString(),
      contentType: res.headers.get('content-type') ?? '',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        const remaining = maxBytes - (total - value.byteLength);
        if (remaining > 0) chunks.push(value.slice(0, remaining));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }

  const decoder = new TextDecoder('utf-8');
  return chunks.map((c) => decoder.decode(c, { stream: true })).join('') + decoder.decode();
}
