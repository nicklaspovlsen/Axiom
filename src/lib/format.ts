const nf = new Intl.NumberFormat('da-DK');
export const kr = (ore: number | null | undefined) => (ore == null ? '–' : `${nf.format(Math.round(ore / 100))} kr.`);
export const toOre = (kroner: string | number | null | undefined) => {
  if (kroner == null || kroner === '') return null;
  const n = typeof kroner === 'number' ? kroner : Number(String(kroner).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};
export const dkDate = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d)) : '–';
export const pct = (n: number, digits = 1) => `${n.toFixed(digits).replace('.', ',')} %`;
export const num = (n: number | null | undefined) => (n == null ? '–' : nf.format(n));
export const str = (v: FormDataEntryValue | null) => { const s = v == null ? '' : String(v).trim(); return s === '' ? null : s; };
export const toNum = (v: FormDataEntryValue | null) => { const s = str(v); if (!s) return null; const n = Number(s.replace(',', '.')); return Number.isFinite(n) ? n : null; };
