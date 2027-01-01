import { openLibraryFile } from '@/lib/server/library';
import { requireOwner } from '@/lib/server/requireOwner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  return requireOwner(request) ?? openLibraryFile((await params).file);
}
