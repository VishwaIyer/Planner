import { NextRequest, NextResponse } from 'next/server';
import { readInstagram } from '@/lib/server/instagram';
import { requireOwner } from '@/lib/server/requireOwner';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const refused = requireOwner(request);
  if (refused) return refused;
  const reply = await readInstagram(new Date(), request.nextUrl.searchParams.has('fresh'));
  return NextResponse.json(reply, { headers: { 'Cache-Control': 'no-store' } });
}
