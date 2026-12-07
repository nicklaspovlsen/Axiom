import { NextResponse } from 'next/server';
import { datafordelerKey, searchAddresses } from '@/lib/datafordeler';
import { supabaseServer } from '@/lib/supabase/server';

// Adresseautocomplete via Datafordelerens DAR (gratis åbne data). Nøglen bliver på serveren.
export async function GET(req: Request) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ configured: true, items: [] }, { status: 401 });
  if (!datafordelerKey()) return NextResponse.json({ configured: false, items: [] });
  const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 120) ?? '';
  if (q.length < 3) return NextResponse.json({ configured: true, items: [] });
  try {
    const items = await searchAddresses(q);
    if (items === null) return NextResponse.json({ configured: true, items: [], error: 'upstream' });
    return NextResponse.json({ configured: true, items });
  } catch {
    return NextResponse.json({ configured: true, items: [], error: 'upstream' });
  }
}
