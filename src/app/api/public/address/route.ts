import { NextResponse } from 'next/server';
import { datafordelerKey, lookupBuilding, searchAddresses } from '@/lib/datafordeler';

// Åbent adresseopslag til forsiden (kun åbne data: adresse + BBR-bygningsdata). Enkel begrænsning pr. IP for at beskytte API-nøglen.
const hits = new Map<string, { n: number; reset: number }>();
function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) { hits.set(ip, { n: 1, reset: now + 60_000 }); if (hits.size > 5000) hits.clear(); return false; }
  h.n += 1;
  return h.n > 40;
}

export async function GET(req: Request) {
  if (!datafordelerKey()) return NextResponse.json({ configured: false, items: [] });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'x';
  if (limited(ip)) return NextResponse.json({ configured: true, items: [], error: 'rate' }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  try {
    const hn = sp.get('husnummer');
    if (hn) return NextResponse.json({ configured: true, building: await lookupBuilding(hn) });
    const q = sp.get('q')?.trim().slice(0, 120) ?? '';
    if (q.length < 4) return NextResponse.json({ configured: true, items: [] });
    const items = await searchAddresses(q);
    return NextResponse.json({ configured: true, items: items ?? [], error: items ? undefined : 'upstream' });
  } catch {
    return NextResponse.json({ configured: true, items: [], error: 'upstream' });
  }
}
