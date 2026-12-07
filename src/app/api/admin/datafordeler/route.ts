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
  if (p.get('probe') === '3') {
    const k = encodeURIComponent(key);
    const call = async (url: string, query: string) => {
      try {
        const r = await fetch(`${url}?apiKey=${k}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), cache: 'no-store' });
        return { status: r.status, body: (await r.text()).slice(0, 6000) };
      } catch (e) { return { status: 0, body: String(e).slice(0, 100) }; }
    };
    const out: Record<string, unknown> = {};
    for (const v of ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7']) {
      const r = await call(`https://graphql.datafordeler.dk/BBR/${v}`, '{ __typename }');
      out[`BBR/${v}`] = r.status;
    }
    const fields = (n: string) => `{ __type(name: "${n}") { fields { name } } }`;
    for (const n of ['DAR_Adresse', 'DAR_Husnummer', 'DAR_Postnummer', 'DAR_NavngivenVej']) out[n] = (await call('https://graphql.datafordeler.dk/DAR/v2', fields(n))).body;
    return NextResponse.json(out);
  }
  if (p.get('probe') === '2') {
    const k = encodeURIComponent(key);
    const q = '{ __typename }';
    const urls = [
      'https://graphql.datafordeler.dk/', 'https://graphql.datafordeler.dk/DAR', 'https://graphql.datafordeler.dk/DAR/v1', 'https://graphql.datafordeler.dk/DAR/V1',
      'https://graphql.datafordeler.dk/DAR/1', 'https://graphql.datafordeler.dk/DAR/v2', 'https://graphql.datafordeler.dk/BBR/v1', 'https://graphql.datafordeler.dk/DAGI/v1',
      'https://graphql.datafordeler.dk/MAT/v1', 'https://graphql.datafordeler.dk/CVR/v1', 'https://graphql.datafordeler.dk/graphql',
    ];
    const out: Record<string, string> = {};
    for (const u of urls) {
      try {
        const r = await fetch(`${u}?apiKey=${k}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }), cache: 'no-store' });
        out[u.replace('https://graphql.datafordeler.dk', '') || '/'] = `${r.status} ${(await r.text()).slice(0, 160).replace(/apiKey=[^&"\s]+/g, 'apiKey=***')}`;
      } catch (e) { out[u] = 'fejl ' + String(e).slice(0, 80); }
    }
    return NextResponse.json(out);
  }
  if (p.get('probe')) {
    const reg = (p.get('register') ?? 'DAR').toUpperCase();
    const q = p.get('query') ?? '{ __typename }';
    const k = encodeURIComponent(key);
    const root = `https://graphql.datafordeler.dk/${reg}/v1`;
    const variants: [string, string, RequestInit][] = [
      ['POST base', `${root}?apiKey=${k}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) }],
      ['POST slash', `${root}/?apiKey=${k}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) }],
      ['POST accept', `${root}?apiKey=${k}`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/graphql-response+json' }, body: JSON.stringify({ query: q }) }],
      ['GET query', `${root}?apiKey=${k}&query=${encodeURIComponent(q)}`, { method: 'GET' }],
      ['GET schema', `${root}/schema?apiKey=${k}`, { method: 'GET' }],
      ['GET graphql', `${root}/graphql?apiKey=${k}&query=${encodeURIComponent(q)}`, { method: 'GET' }],
    ];
    const out: Record<string, string> = {};
    for (const [name, url, init] of variants) {
      try { const r = await fetch(url, { ...init, cache: 'no-store' }); out[name] = `${r.status} ${(await r.text()).slice(0, 220).replace(/apiKey=[^&"\s]+/g, 'apiKey=***')}`; }
      catch (e) { out[name] = 'fejl ' + String(e).slice(0, 100); }
    }
    return NextResponse.json(out);
  }
  const schema = p.get('schema');
  const register = (schema ?? p.get('register') ?? '').toUpperCase();
  if (!['DAR', 'BBR', 'DAGI', 'MAT'].includes(register)) return NextResponse.json({ error: 'ukendt register' }, { status: 400 });

  const defaultVersion: Record<string, string> = { DAR: 'v2', BBR: 'v3' };
  const version = (p.get('version') ?? defaultVersion[register] ?? 'v1').replace(/[^a-zA-Z0-9]/g, '');
  const base = `https://graphql.datafordeler.dk/${register}/${version}`;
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
