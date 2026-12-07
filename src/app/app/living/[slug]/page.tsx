import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { kr } from '@/lib/format';
import { toggleSaved } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Artikel({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; fejl?: string }> }) {
  const { slug } = await params;
  const q = await searchParams;
  const s = await requireMember();
  const sb = await supabaseServer();
  const { data: a } = await sb.from('inspiration_articles').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
  if (!a) notFound();
  const { data: sv } = await sb.from('saved_inspiration').select('article_id').eq('member_id', s.memberId).eq('article_id', a.id).maybeSingle();

  const low = a.cost_estimate_low as number | null, high = a.cost_estimate_high as number | null;
  const price = low != null && high != null ? `${kr(low)} – ${kr(high)}` : low != null ? `Fra ${kr(low)}` : high != null ? `Op til ${kr(high)}` : null;
  const showEstimates = Boolean(a.estimate_source) && (price || a.value_effect_note);

  return (
    <>
      <p><Link href="/app/living">← Tilbage til Living</Link></p>
      <h1>{a.title}</h1>
      <p className="sub"><span className="tag">{a.category}</span>{a.summary ? ` ${a.summary}` : ''}</p>
      {q.ok && <div className="ok">{q.ok}</div>}
      {q.fejl && <div className="err">{q.fejl}</div>}

      {showEstimates && (
        <div className="panel">
          <h2>Pris og værdieffekt</h2>
          <div className="grid2">
            {price && <div className="metric"><span>Prisinterval (skøn)</span><b>{price}</b></div>}
            {a.value_effect_note && <div className="metric"><span>Mulig værdieffekt</span><small style={{ color: 'inherit', fontSize: '1rem' }}>{a.value_effect_note}</small></div>}
          </div>
          <p className="sub" style={{ marginTop: 12 }}>Kilde: {a.estimate_source}. Skøn, ikke en garanti for pris eller værdistigning i din bolig.</p>
        </div>
      )}

      <div className="panel">
        {a.body ? <div style={{ whiteSpace: 'pre-wrap' }}>{a.body}</div> : <div className="empty"><b>Ingen tekst</b>Artiklen har ikke noget indhold endnu.</div>}
      </div>

      <form action={toggleSaved}>
        <input type="hidden" name="article_id" value={a.id} /><input type="hidden" name="back" value={`/app/living/${a.slug}`} />
        <button className="btn" type="submit">{sv ? 'Fjern fra gemte' : 'Gem artiklen'}</button>
      </form>
    </>
  );
}
