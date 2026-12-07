import { NextResponse } from 'next/server';
import { datafordelerKey, lookupBuilding } from '@/lib/datafordeler';
import { supabaseServer } from '@/lib/supabase/server';

// BBR-bygningsdata (efterfølger til OIS) for et DAR-husnummer. Kun åbne felter; ingen ejer- eller vurderingsdata.
export async function GET(req: Request) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ building: null }, { status: 401 });
  if (!datafordelerKey()) return NextResponse.json({ configured: false, building: null });
  const h = new URL(req.url).searchParams.get('husnummer') ?? '';
  try {
    const building = await lookupBuilding(h);
    return NextResponse.json({ configured: true, building, source: 'BBR via Datafordeler', fetched_at: new Date().toISOString() });
  } catch {
    return NextResponse.json({ configured: true, building: null, error: 'upstream' });
  }
}
