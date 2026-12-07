'use client';
import { useEffect, useRef, useState } from 'react';

interface Suggestion { text: string; id: string | null; husnummer?: string | null; postal_code: string | null; city: string | null }
interface Building { year_built: number | null; total_area: number | null; residential_area: number | null; floors: number | null; usage_label: string | null; suggested_type: string | null }

export default function AddressField({ defaultValue = '' }: { defaultValue?: string }) {
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [meta, setMeta] = useState<{ id: string | null; postal_code: string | null; city: string | null }>({ id: null, postal_code: null, city: null });
  const [bbr, setBbr] = useState<Building | null>(null);
  const wrap = useRef<HTMLSpanElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.length < 3) { setItems([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/address?q=${encodeURIComponent(q)}`);
        const j = await r.json();
        setConfigured(j.configured);
        setItems(j.items ?? []);
      } catch { setItems([]); }
    }, 250);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q]);

  // Udfylder kun tomme felter, så intet brugeren selv har skrevet overskrives.
  async function pick(sg: Suggestion) {
    setQ(sg.text); setMeta({ id: sg.id, postal_code: sg.postal_code, city: sg.city }); setItems([]); setBbr(null);
    if (!sg.husnummer) return;
    try {
      const r = await fetch(`/api/address/bbr?husnummer=${encodeURIComponent(sg.husnummer)}`);
      const j = await r.json();
      const b: Building | null = j.building ?? null;
      setBbr(b);
      const form = wrap.current?.closest('form');
      if (!b || !form) return;
      const set = (name: string, v: string | number | null) => {
        const el = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
        if (el && v !== null && v !== '' && !el.value) el.value = String(v);
      };
      set('area_m2', b.residential_area ?? b.total_area);
      set('floor', b.floors);
      set('property_type', b.suggested_type);
    } catch { /* adressen er stadig valgt */ }
  }

  return (
    <>
      <span ref={wrap} hidden />
      <label className="fld">Adresse
        <input name="address" value={q} onChange={(e) => { setQ(e.target.value); setMeta({ id: null, postal_code: null, city: null }); }} autoComplete="street-address" required />
        {configured === false && <small>Adresseopslag er ikke aktiveret endnu. Skriv adressen selv, fx “Vejnavn 1, 2100 København Ø”.</small>}
      </label>
      {items.length > 0 && (
        <div className="addr-list" role="listbox">
          {items.map((s) => (
            <button type="button" key={s.text} role="option" onClick={() => pick(s)}>{s.text}</button>
          ))}
        </div>
      )}
      {bbr && (
        <p className="muted" style={{ fontSize: 13 }}>
          Hentet fra BBR (Datafordeler): {[bbr.usage_label, bbr.year_built ? `opført ${bbr.year_built}` : null, bbr.residential_area ?? bbr.total_area ? `${bbr.residential_area ?? bbr.total_area} m²` : null, bbr.floors ? `${bbr.floors} etage${bbr.floors > 1 ? 'r' : ''}` : null].filter(Boolean).join(' · ')}. Tomme felter er udfyldt; tjek dem og ret hvis noget ikke passer.
        </p>
      )}
      <input type="hidden" name="address_id" value={meta.id ?? ''} />
      <input type="hidden" name="postal_code" value={meta.postal_code ?? ''} />
      <input type="hidden" name="city" value={meta.city ?? ''} />
    </>
  );
}
