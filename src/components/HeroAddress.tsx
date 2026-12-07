'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

interface Hit { text: string; id: string; husnummer: string | null; postal_code: string | null; city: string | null }
interface Building { year_built: number | null; total_area: number | null; residential_area: number | null; floors: number | null; usage_label: string | null }

export default function HeroAddress() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Hit[]>([]);
  const [sel, setSel] = useState<Hit | null>(null);
  const [b, setB] = useState<Building | null | undefined>(undefined);
  const [off, setOff] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (t.current) clearTimeout(t.current);
    if (sel || q.length < 4) { setItems([]); return; }
    t.current = setTimeout(async () => {
      try {
        const j = await (await fetch(`/api/public/address?q=${encodeURIComponent(q)}`)).json();
        if (j.configured === false) setOff(true);
        setItems(j.items ?? []);
      } catch { setItems([]); }
    }, 250);
    return () => { if (t.current) clearTimeout(t.current); };
  }, [q, sel]);

  async function pick(h: Hit) {
    setSel(h); setQ(h.text); setItems([]); setB(undefined);
    if (!h.husnummer) { setB(null); return; }
    try { const j = await (await fetch(`/api/public/address?husnummer=${encodeURIComponent(h.husnummer)}`)).json(); setB(j.building ?? null); } catch { setB(null); }
  }

  if (off) return null; // Vises kun, når opslaget er aktivt.
  const facts = b ? [b.usage_label, b.year_built ? `opført ${b.year_built}` : null, (b.residential_area ?? b.total_area) ? `${b.residential_area ?? b.total_area} m²` : null, b.floors ? `${b.floors} etage${b.floors > 1 ? 'r' : ''}` : null].filter(Boolean) : [];
  const href = sel ? `/opret?${new URLSearchParams({ adresse: sel.text, aid: sel.id, hn: sel.husnummer ?? '' }).toString()}` : '/opret';

  return (
    <div className="hero-addr">
      <label htmlFor="hero-addr-in">Se din bolig på 10 sekunder</label>
      <input id="hero-addr-in" value={q} onChange={(e) => { setQ(e.target.value); setSel(null); setB(undefined); }} placeholder="Skriv din adresse" autoComplete="off" />
      {items.length > 0 && (
        <div className="addr-list" role="listbox">
          {items.map((h) => <button type="button" key={h.id} role="option" onClick={() => pick(h)}>{h.text}</button>)}
        </div>
      )}
      {sel && (
        <div className="hero-addr-card">
          <b>{sel.text}</b>
          <p>{b === undefined ? 'Henter fra BBR …' : facts.length ? `${facts.join(' · ')}. Kilde: BBR.` : 'Vi fandt ingen bygningsdata for adressen.'}</p>
          <Link className="btn light" href={href}>Bliv medlem med denne adresse</Link>
        </div>
      )}
    </div>
  );
}
