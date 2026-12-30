import { NextResponse, type NextRequest } from 'next/server';
import { findTrip, inIndia } from '@/lib/server/rivers';
import type { LngLat } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 30; // seconds; terrain may need two tries of 8 s each

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const lat = Number(q.get('lat') ?? NaN), lng = Number(q.get('lng') ?? NaN);
  const name = q.get('n')?.trim().slice(0, 40) || undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return NextResponse.json({ error: 'That is not a valid place.' }, { status: 400 });
  const p: LngLat = [lng, lat];
  if (!inIndia(p)) return NextResponse.json({ error: 'That place is outside India. Pick somewhere inside India.' }, { status: 404 });
  const found = await findTrip(p, name);
  if (!found) return NextResponse.json({ error: 'No river found within 60 km. Try a little further away.' }, { status: 404 });
  // without terrain the start is only a straight line: say so, and let nobody keep it
  if (!found.sure) return NextResponse.json({ ...found.trip, sure: false }, { headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(found.trip, { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=2592000' } });
}
