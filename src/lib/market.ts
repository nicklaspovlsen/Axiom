// Danmarks Statistik, tabel EJ56 "Prisindeks for ejendomssalg" (åbent API, ingen nøgle).
export const AREAS: [string, string][] = [
  ['000', 'Hele landet'], ['084', 'Region Hovedstaden'], ['085', 'Region Sjælland'],
  ['083', 'Region Syddanmark'], ['082', 'Region Midtjylland'], ['081', 'Region Nordjylland'],
];
export const CATS: [string, string][] = [['0111', 'Enfamiliehuse'], ['2103', 'Ejerlejligheder'], ['0801', 'Sommerhuse']];
export const SOURCE = 'Danmarks Statistik, tabel EJ56 (Prisindeks for ejendomssalg)';

export interface IdxRow { area: string; cat: string; unit: 'index' | 'qoq' | 'yoy'; quarter: string; value: number }

const UNIT: Record<string, IdxRow['unit']> = { '100': 'index', '210': 'qoq', '310': 'yoy' };

export async function priceIndex(areas: string[], cats: string[]): Promise<IdxRow[] | null> {
  try {
    const r = await fetch('https://api.statbank.dk/v1/data', {
      method: 'POST', headers: { 'content-type': 'application/json' }, next: { revalidate: 21600 }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ table: 'EJ56', format: 'CSV', lang: 'da', delimiter: 'Semicolon', valuePresentation: 'Code', variables: [
        { code: 'OMRÅDE', values: areas }, { code: 'EJENDOMSKATE', values: cats }, { code: 'TAL', values: ['100', '210', '310'] }, { code: 'Tid', values: ['*'] },
      ] }),
    });
    if (!r.ok) return null;
    const lines = (await r.text()).trim().split(/\r?\n/).slice(1);
    const out: IdxRow[] = [];
    for (const l of lines) {
      const [area, cat, tal, tid, val] = l.split(';');
      const v = Number(String(val).replace(',', '.'));
      if (!UNIT[tal] || !Number.isFinite(v)) continue;
      out.push({ area, cat, unit: UNIT[tal], quarter: tid, value: v });
    }
    return out;
  } catch { return null; }
}

export const quarterLabel = (q: string) => q.replace(/(\d{4})K(\d)/, '$2. kvt. $1');
const pf = (n: number) => n.toFixed(1).replace('.', ',');

export function latest(rows: IdxRow[], area: string, cat: string, unit: IdxRow['unit']) {
  const s = rows.filter((r) => r.area === area && r.cat === cat && r.unit === unit).sort((a, b) => a.quarter.localeCompare(b.quarter));
  return s[s.length - 1] ?? null;
}

// Rene tal, ingen AI: sætninger bygget direkte af de hentede værdier.
export function buildSections(rows: IdxRow[], areas: string[], cats: string[], today: string) {
  const aName = new Map(AREAS), cName = new Map(CATS);
  return areas.map((a) => {
    const lines = cats.map((c) => {
      const idx = latest(rows, a, c, 'index'); const yoy = latest(rows, a, c, 'yoy'); const qoq = latest(rows, a, c, 'qoq');
      if (!idx) return null;
      return `${cName.get(c)}: indeks ${pf(idx.value)} i ${quarterLabel(idx.quarter)}${yoy ? `, ${yoy.value >= 0 ? '+' : ''}${pf(yoy.value)} % ift. samme kvartal året før` : ''}${qoq ? `, ${qoq.value >= 0 ? '+' : ''}${pf(qoq.value)} % ift. kvartalet før` : ''}.`;
    }).filter(Boolean);
    return { heading: aName.get(a) ?? a, body: lines.join('\n'), source: SOURCE, source_date: today };
  }).filter((s) => s.body);
}
