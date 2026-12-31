import { describe, expect, it } from 'vitest';
import { validateSafeExternalUrl } from '../ssrf';

describe('SSRF URL validator', () => {
  it('blocks loopback, RFC1918, link-local, metadata, IPv6 local, and non-http protocols', () => {
    const blocked = [
      'http://127.0.0.1/admin',
      'http://localhost:3000/api',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'http://192.168.1.1/',
      'http://172.16.0.1/',
      'http://[::1]/secret',
      'http://metadata.google.internal/computeMetadata/v1/',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'http://user:pass@example.com/',
      'http://2130706433/',
    ];

    for (const url of blocked) {
      const res = validateSafeExternalUrl(url);
      expect(res.ok, `Expected ${url} to be blocked`).toBe(false);
    }
  });

  it('allows valid external http/https URLs', () => {
    const allowed = [
      'https://arxiv.org/abs/1706.03762',
      'https://api.crossref.org/works/10.1145/3292500.3330701',
      'https://nextjs.org/docs',
    ];
    for (const url of allowed) {
      const res = validateSafeExternalUrl(url);
      expect(res.ok, `Expected ${url} to be allowed`).toBe(true);
    }
  });
});
