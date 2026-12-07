// Server-side klient til Datafordelerens GraphQL (gratis åbne data via API-nøgle).
// Nøglen forlader aldrig serveren. Beskyttede registre (ejere, vurderinger) er IKKE tilgængelige med en API-nøgle.
const BASE = 'https://graphql.datafordeler.dk';
export const DAR_VERSION = 'v2';
export const BBR_VERSION = 'v3';

export function datafordelerKey() { return process.env.DATAFORDELER_API_KEY ?? ''; }

export async function dfQuery<T>(register: 'DAR' | 'BBR', version: string, query: string): Promise<T | null> {
  const key = datafordelerKey();
  if (!key) return null;
  const r = await fetch(`${BASE}/${register}/${version}?apiKey=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { data?: T; errors?: unknown };
  if (j.errors || !j.data) return null;
  return j.data;
}

// Bitemporale argumenter: "nu".
export const nowArgs = () => { const t = new Date().toISOString(); return `registreringstid: "${t}", virkningstid: "${t}"`; };
const lit = (s: string) => JSON.stringify(s);

export interface AddressHit { text: string; id: string; husnummer: string | null; postal_code: string | null; city: string | null }

// DAR's startsWith skelner mellem store og små bogstaver, og adresserne står som "Vej 1, 1234 By".
// Derfor prøver vi flere stavemåder af det brugeren skriver og lægger resultaterne sammen.
function variants(raw: string): string[] {
  const q = raw.trim().replace(/\s+/g, ' ').replace(/ (\d{4})(?=\s|$)/g, ', $1').replace(/,\s*,/g, ',');
  const up = (w: string) => (w ? w[0].toUpperCase() + w.slice(1) : w);
  const capFirst = up(q);
  const title = q.split(' ').map(up).join(' ');
  return [...new Set([q, capFirst, title])];
}

export async function searchAddresses(raw: string): Promise<AddressHit[] | null> {
  const results = await Promise.all(variants(raw).map((q) => dfQuery<{ DAR_Adresse: { nodes: { id_lokalId: string; adressebetegnelse: string; husnummer: string | null }[] } }>(
    'DAR', DAR_VERSION,
    `{ DAR_Adresse(first: 10, ${nowArgs()}, where: { adressebetegnelse: { startsWith: ${lit(q)} } }) { nodes { id_lokalId adressebetegnelse husnummer } } }`
  ).catch(() => null)));
  if (results.every((r) => r === null)) return null;
  const seen = new Set<string>();
  const out: AddressHit[] = [];
  for (const data of results) {
    for (const n of data?.DAR_Adresse?.nodes ?? []) {
      if (!n.adressebetegnelse || seen.has(n.id_lokalId)) continue;
      seen.add(n.id_lokalId);
      const m = n.adressebetegnelse.match(/,\s*(\d{4})\s+(.+)$/);
      out.push({ text: n.adressebetegnelse, id: n.id_lokalId, husnummer: n.husnummer ?? null, postal_code: m?.[1] ?? null, city: m?.[2] ?? null });
    }
  }
  out.sort((a, b) => a.text.localeCompare(b.text, 'da', { numeric: true }));
  return out.slice(0, 8);
}

export interface BuildingInfo {
  year_built: number | null; total_area: number | null; residential_area: number | null; built_area: number | null;
  usage_code: string | null; usage_label: string | null; floors: number | null; suggested_type: string | null;
}
const USAGE: Record<string, [string, string | null]> = {
  '110': ['Stuehus til landbrugsejendom', null], '120': ['Fritliggende enfamiliehus', 'villa'], '121': ['Sammenbygget enfamiliehus', 'raekkehus'],
  '122': ['Fritliggende enfamiliehus i tæt-lav bebyggelse', 'villa'], '130': ['Række-, kæde- eller dobbelthus', 'raekkehus'],
  '131': ['Række-, kæde- og klyngehus', 'raekkehus'], '132': ['Dobbelthus', 'raekkehus'], '140': ['Etagebolig-bygning, flerfamiliehus eller to-familiehus', 'ejerlejlighed'],
  '150': ['Kollegium', null], '160': ['Boligbygning til døgninstitution', null], '190': ['Anden bygning til helårsbeboelse', null],
  '510': ['Sommerhus', 'fritidshus'], '520': ['Feriekoloni', 'fritidshus'], '530': ['Feriecenter, center til campingplads', null], '540': ['Kolonihavehus', 'fritidshus'], '590': ['Anden bygning til fritidsformål', 'fritidshus'],
};
const num = (v: unknown) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// Henter bygninger på et husnummer og vælger hovedbygningen: største bygning med boligkode (1xx), ellers største.
export async function lookupBuilding(husnummer: string): Promise<BuildingInfo | null> {
  if (!/^[0-9a-fA-F-]{36}$/.test(husnummer)) return null;
  const data = await dfQuery<{ BBR_Bygning: { nodes: Record<string, unknown>[] } }>(
    'BBR', BBR_VERSION,
    `{ BBR_Bygning(first: 50, ${nowArgs()}, where: { husnummer: { eq: ${lit(husnummer)} } }) { nodes { id_lokalId status byg026Opfoerelsesaar byg038SamletBygningsareal byg039BygningensSamledeBoligAreal byg041BebyggetAreal byg021BygningensAnvendelse byg054AntalEtager } } }`
  );
  if (!data) return null;
  const byId = new Map<string, Record<string, unknown>>();
  for (const n of data.BBR_Bygning?.nodes ?? []) if (!byId.has(String(n.id_lokalId))) byId.set(String(n.id_lokalId), n);
  const all = [...byId.values()];
  if (!all.length) return null;
  const area = (n: Record<string, unknown>) => num(n.byg038SamletBygningsareal) ?? 0;
  const resi = all.filter((n) => String(n.byg021BygningensAnvendelse ?? '').startsWith('1') || String(n.byg021BygningensAnvendelse ?? '').startsWith('5'));
  const main = (resi.length ? resi : all).sort((a, b) => area(b) - area(a))[0];
  const code = main.byg021BygningensAnvendelse ? String(main.byg021BygningensAnvendelse) : null;
  const u = code ? USAGE[code] : undefined;
  return {
    year_built: num(main.byg026Opfoerelsesaar), total_area: num(main.byg038SamletBygningsareal),
    residential_area: num(main.byg039BygningensSamledeBoligAreal), built_area: num(main.byg041BebyggetAreal),
    usage_code: code, usage_label: u?.[0] ?? null, floors: num(main.byg054AntalEtager), suggested_type: u?.[1] ?? null,
  };
}
