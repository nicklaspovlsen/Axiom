import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';

// Kun administratorer. Henter skema eller kører en forespørgsel mod Datafordeler med serverens nøgle.
// Nøglen forlader aldrig serveren. Bruges til at udforske felter, før opslag bygges.
//   GET ?schema=DAR   → skemaet (SDL)
//   GET ?register=DAR&query=...  → GraphQL-forespørgsel
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== 'admin') return NextResponse.json({ error: 'forbudt' }, { status: 403 });
  const key = process.env.DATAFORDELER_API_KEY;
  if (!key) return NextResponse.json({ error: 'DATAFORDELER_API_KEY er ikke sat' }, { status: 503 });

  const p = new URL(req.url).searchParams;
  if (p.get('check')) return NextResponse.json({ length: key.length, trimmedLength: key.trim().length, hasWhitespace: /\s/.test(key), hasQuotes: /["']/.test(key), looksLikeUuid: /^[0-9a-f-]{36}$/i.test(key.trim()) });
  const schema = p.get('schema');
  const register = (schema ?? p.get('register') ?? '').toUpperCase();
  if (!['DAR', 'BBR', 'DAGI', 'MAT'].includes(register)) return NextResponse.json({ error: 'ukendt register' }, { status: 400 });

  const base = `https://graphql.datafordeler.dk/${register}/v1`;
  try {
    if (schema) {
      const r = await fetch(`${base}/schema?apiKey=${encodeURIComponent(key)}`, { cache: 'no-store' });
      const text = await r.text();
      return new NextResponse(text.slice(0, 900000), { status: r.status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    const query = p.get('query');
    if (!query) return NextResponse.json({ error: 'mangler query' }, { status: 400 });
    const r = await fetch(`${base}?apiKey=${encodeURIComponent(key)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), cache: 'no-store',
    });
    return new NextResponse((await r.text()).slice(0, 900000), { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8' } });
  } catch (e) {
    return NextResponse.json({ error: 'kald fejlede', detail: String(e) }, { status: 502 });
  }
}
