import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { libraryUrl } from '../library';
import { openLibraryFile } from '@/lib/server/library';

describe('library links', () => {
  it('links documents and ignores anything else', () => {
    expect(libraryUrl('50 Ideas → Plans.html')).toBe('/api/library/50%20Ideas%20%E2%86%92%20Plans.html');
    expect(libraryUrl('Ledger.html#tuf')).toBe('/api/library/Ledger.html');
    expect(libraryUrl('template:tuf-dsa-contest-2027')).toBeNull();
    expect(libraryUrl('')).toBeNull();
  });
});

describe('opening a library file', () => {
  let folder = '';
  beforeAll(async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'library-'));
    folder = path.join(root, '.');
    await writeFile(path.join(folder, 'Plan.html'), '<!DOCTYPE html><title>Plan</title>');
    await writeFile(path.join(folder, 'notes.txt'), 'x');
  });

  it('sandboxes pages so they cannot read the planner', async () => {
    const res = await openLibraryFile('Plan.html', folder);
    expect(res.status).toBe(200);
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain('sandbox');
    expect(csp).not.toContain('allow-same-origin');
    const html = await res.text();
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<title>Plan</title>');
  });

  it('refuses paths, unknown types and missing files', async () => {
    for (const name of ['../package.json', '..\\package.json', '.env.local', 'notes.txt', 'Missing.html']) {
      expect((await openLibraryFile(name, folder)).status).toBe(404);
    }
    expect((await openLibraryFile('Plan.html', path.join(folder, 'nowhere'))).status).toBe(404);
  });
});
