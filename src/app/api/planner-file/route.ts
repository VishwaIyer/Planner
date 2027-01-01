import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getDublinParts } from '@/lib/domain/time';
import { dataFolder, keepCopy, listBackups, readBackup, readPlanner, writePlanner } from '@/lib/server/plannerFile';
import { requireOwner } from '@/lib/server/requireOwner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_CHARS = 60_000_000;

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const failed = (err: unknown) => {
  const code = (err as NodeJS.ErrnoException).code;
  return reply({ error: code === 'ENOSPC' ? 'disk_full' : 'file_error', code: code ?? null }, 500);
};

/** Enough to be sure this is a planner, and not something cut short. */
const PlannerShape = z.object({
  version: z.number(),
  tasks: z.array(z.unknown()),
  settings: z.object({}).passthrough(),
});

function isPlanner(raw: string): boolean {
  try {
    return PlannerShape.safeParse(JSON.parse(raw)).success;
  } catch {
    return false;
  }
}

/**
 * GET            the saved planner
 * GET ?rev=...   the saved planner only if it has changed since that version
 * GET ?backups   the list of backups
 * GET ?backup=.. one backup
 * GET ?about     which build is running, for the desktop icon
 */
export async function GET(request: NextRequest) {
  const refused = requireOwner(request);
  if (refused) return refused;
  const query = request.nextUrl.searchParams;
  if (query.has('about')) return reply({ app: 'planner', build: process.env.PLANNER_BUILD ?? null, pid: process.pid });
  const folder = dataFolder();
  if (!folder) return reply({ enabled: false });
  try {
    if (query.has('backups')) return reply({ enabled: true, backups: await listBackups(folder) });
    const name = query.get('backup');
    if (name !== null) {
      const raw = await readBackup(folder, name);
      return raw === null ? reply({ error: 'not_found' }, 404) : reply({ enabled: true, raw });
    }
    const file = await readPlanner(folder);
    if (file && file.rev === query.get('rev')) return reply({ enabled: true, folder, unchanged: true });
    return reply({ enabled: true, folder, file });
  } catch (err) {
    return failed(err);
  }
}

const KeepSchema = z.enum(['before-restore', 'before-update', 'from-browser', 'unreadable']);
const SaveSchema = z.object({
  raw: z.string().max(MAX_CHARS),
  baseRev: z.string().nullable(),
  keep: KeepSchema.optional(),
});
const CopySchema = z.object({ raw: z.string().max(MAX_CHARS), reason: KeepSchema });

async function readBody<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T | null> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/** Saves the planner. 409 sends back the newer version when another window got there first. */
export async function PUT(request: NextRequest) {
  const refused = requireOwner(request);
  if (refused) return refused;
  const folder = dataFolder();
  if (!folder) return reply({ enabled: false });
  const body = await readBody(request, SaveSchema);
  if (!body || !isPlanner(body.raw)) return reply({ error: 'not_a_planner' }, 400);
  try {
    const result = await writePlanner(folder, { ...body, dateKey: getDublinParts(new Date()).dateKey });
    return result.ok ? reply({ enabled: true, ...result }) : reply({ enabled: true, file: result.current }, 409);
  } catch (err) {
    return failed(err);
  }
}

/** Keeps a copy among the backups without changing the planner. */
export async function POST(request: NextRequest) {
  const refused = requireOwner(request);
  if (refused) return refused;
  const folder = dataFolder();
  if (!folder) return reply({ enabled: false });
  const body = await readBody(request, CopySchema);
  if (!body) return reply({ error: 'bad_request' }, 400);
  try {
    await keepCopy(folder, body.reason, body.raw);
    return reply({ enabled: true, ok: true });
  } catch (err) {
    return failed(err);
  }
}
