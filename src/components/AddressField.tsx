'use client';
import { useEffect, useRef, useState } from 'react';

interface Suggestion { text: string; id: string | null; postal_code: string | null; city: string | null }

export default function AddressField({ defaultValue = '' }: { defaultValue?: string }) {
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [meta, setMeta] = useState<{ id: string | null; postal_code: string | null; city: string | null }>({ id: null, postal_code: null, city: null });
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

  return (
    <>
      <label className="fld">Adresse
        <input name="address" value={q} onChange={(e) => { setQ(e.target.value); setMeta({ id: null, postal_code: null, city: null }); }} autoComplete="street-address" required />
        {configured === false && <small>Adresseopslag er ikke aktiveret endnu. Skriv adressen selv, fx “Vejnavn 1, 2100 København Ø”.</small>}
      </label>
      {items.length > 0 && (
        <div className="addr-list" role="listbox">
          {items.map((s) => (
            <button type="button" key={s.text} role="option" onClick={() => { setQ(s.text); setMeta({ id: s.id, postal_code: s.postal_code, city: s.city }); setItems([]); }}>{s.text}</button>
          ))}
        </div>
      )}
      <input type="hidden" name="address_id" value={meta.id ?? ''} />
      <input type="hidden" name="postal_code" value={meta.postal_code ?? ''} />
      <input type="hidden" name="city" value={meta.city ?? ''} />
    </>
  );
}
