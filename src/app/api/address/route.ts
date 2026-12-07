import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { supabaseServer } from '@/lib/supabase/server';

// Adresseopslag via serveren, så nøgler aldrig når browseren.
// OBS: Svarformatet er skrevet til et autocomplete-endpoint i DAWA-stil (felterne "tekst" og "adresse.id/postnr/postnrnavn").
// Verificér mod den udbyder, I vælger, før funktionen regnes som aktiv. DAWA er ifølge udbydere lukket pr. 1. juli 2026.
export async function GET(req: Request) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ configured: true, items: [] }, { status: 401 });
  if (!env.addressApiUrl) return NextResponse.json({ configured: false, items: [] });

  const q = new URL(req.url).searchParams.get('q')?.slice(0, 120) ?? '';
  if (q.length < 3) return NextResponse.json({ configured: true, items: [] });
  try {
    const u = new URL(env.addressApiUrl);
    u.searchParams.set('q', q);
    const r = await fetch(u, { headers: env.addressApiToken ? { authorization: `Bearer ${env.addressApiToken}` } : {}, cache: 'no-store' });
    if (!r.ok) return NextResponse.json({ configured: true, items: [], error: r.status });
    const raw = (await r.json()) as unknown;
    const arr = Array.isArray(raw) ? raw : [];
    const items = arr.slice(0, 8).map((x: Record<string, any>) => ({
      text: String(x.tekst ?? x.text ?? ''),
      id: x.adresse?.id ?? x.id ?? null,
      postal_code: x.adresse?.postnr ?? x.postnr ?? null,
      city: x.adresse?.postnrnavn ?? x.postnrnavn ?? null,
    })).filter((i) => i.text);
    return NextResponse.json({ configured: true, items });
  } catch {
    return NextResponse.json({ configured: true, items: [] });
  }
}
