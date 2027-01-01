import { mkdtemp, readdir, readFile, rm, utimes, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { keepCopy, listBackups, readBackup, readPlanner, writePlanner } from '@/lib/server/plannerFile';
import { chooseCopy } from '@/lib/store/fileProtocol';

let folder: string;
beforeEach(async () => void (folder = await mkdtemp(path.join(tmpdir(), 'planner-test-'))));
afterEach(() => rm(folder, { recursive: true, force: true }));
const names = () => readdir(path.join(folder, 'backups'));

describe('planner file', () => {
  it('saves, with one backup a day that ends as that day ended', async () => {
    const one = await writePlanner(folder, { raw: 'a', baseRev: null, dateKey: '2027-01-01' });
    if (!one.ok) throw new Error('refused');
    const two = await writePlanner(folder, { raw: 'b', baseRev: one.rev, dateKey: '2027-01-01' });
    if (!two.ok) throw new Error('refused');
    await writePlanner(folder, { raw: 'c', baseRev: two.rev, dateKey: '2027-01-02' });
    expect((await readPlanner(folder))?.raw).toBe('c');
    expect(await readBackup(folder, '2027-01-01.json')).toBe('b');
    expect(await names()).toEqual(['2027-01-01.json', '2027-01-02.json']);
  });

  it('refuses to replace a version the window has not seen, even when both save at once', async () => {
    const first = await writePlanner(folder, { raw: 'a', baseRev: null, dateKey: '2027-01-01' });
    if (!first.ok) throw new Error('refused');
    const both = await Promise.all(['b', 'c'].map((raw) => writePlanner(folder, { raw, baseRev: first.rev, dateKey: '2027-01-01' })));
    expect(both.map((r) => r.ok)).toEqual([true, false]);
    expect((await readPlanner(folder))?.raw).toBe('b');
  });

  it('keeps 30 days and 10 restore copies, and never removes anything else', async () => {
    const backups = path.join(folder, 'backups');
    await mkdir(backups);
    for (let d = 1; d <= 31; d++) await writeFile(path.join(backups, `2026-12-${String(d).padStart(2, '0')}.json`), 'x');
    for (let n = 10; n < 22; n++) await writeFile(path.join(backups, `before-restore-2026-12-01T10-00-00-0${n}.json`), 'x');
    await writeFile(path.join(backups, 'my own notes.txt'), 'x');
    await keepCopy(folder, 'from-browser', 'x');
    await writePlanner(folder, { raw: 'a', baseRev: null, dateKey: '2027-01-01' });
    const left = await names();
    expect(left.filter((n) => /^\d/.test(n))).toHaveLength(30);
    expect(left).not.toContain('2026-12-01.json');
    expect(left).toContain('2027-01-01.json');
    expect(left.filter((n) => n.startsWith('before-restore'))).toHaveLength(10);
    expect(left).toContain('my own notes.txt');
    expect(left.some((n) => n.startsWith('from-browser'))).toBe(true);
  });

  it('lists its own backups newest first, and opens nothing else', async () => {
    await writePlanner(folder, { raw: 'a', baseRev: null, dateKey: '2027-01-01' });
    await keepCopy(folder, 'before-restore', 'b');
    await utimes(path.join(folder, 'backups', '2027-01-01.json'), 1, 1);
    await writeFile(path.join(folder, 'backups', 'other.json'), 'x');
    const list = await listBackups(folder);
    expect(list).toHaveLength(2);
    expect(list[1]?.name).toBe('2027-01-01.json');
    expect(await readBackup(folder, list[0]!.name)).toBe('b');
    for (const name of ['other.json', '../planner.json', '..\\planner.json']) expect(await readBackup(folder, name)).toBeNull();
  });

  it('leaves no half-written files behind', async () => {
    await writePlanner(folder, { raw: 'a', baseRev: null, dateKey: '2027-01-01' });
    expect(await readdir(folder)).toEqual(['backups', 'planner.json']);
    expect(await readFile(path.join(folder, 'planner.json'), 'utf8')).toBe('a');
  });
});

describe('choosing which copy to open', () => {
  const file = { rev: 'r2', updatedAt: '2027-01-02T10:00:00Z' };
  const older = { updatedAt: '2027-01-01T10:00:00Z' };
  const newer = { updatedAt: '2027-01-03T10:00:00Z' };
  it('never drops a copy that differs', () => {
    expect(chooseCopy({ file: null, browser: null, note: null })).toEqual({ use: 'new' });
    expect(chooseCopy({ file: null, browser: older, note: null })).toEqual({ use: 'browser', keepFile: false });
    expect(chooseCopy({ file, browser: null, note: null })).toEqual({ use: 'file', keepBrowser: false });
    expect(chooseCopy({ file, browser: newer, note: null })).toEqual({ use: 'file', keepBrowser: true });
    expect(chooseCopy({ file, browser: older, note: { rev: 'r1', ahead: false } })).toEqual({ use: 'file', keepBrowser: false });
    expect(chooseCopy({ file, browser: newer, note: { rev: 'r2', ahead: true } })).toEqual({ use: 'browser', keepFile: false });
    expect(chooseCopy({ file, browser: newer, note: { rev: 'r1', ahead: true } })).toEqual({ use: 'browser', keepFile: true });
    expect(chooseCopy({ file, browser: older, note: { rev: 'r1', ahead: true } })).toEqual({ use: 'file', keepBrowser: true });
  });
});
