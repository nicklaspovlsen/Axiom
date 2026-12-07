import { supabaseServer } from '@/lib/supabase/server';
import { kr, dkDate } from '@/lib/format';

// Samler KUN medlemmets egne data. Dokumentuddrag medtages kun for dokumenter med AI-samtykke.
export async function buildMemberContext(memberId: string): Promise<string> {
  const sb = await supabaseServer();
  const { data: p } = await sb.from('properties').select('*').eq('member_id', memberId).eq('is_primary', true).limit(1).maybeSingle();
  const lines: string[] = ['MEDLEMSDATA (egne oplysninger; alt andet er ukendt):'];
  if (!p) { lines.push('Ingen bolig er registreret endnu.'); return lines.join('\n'); }
  lines.push(`Bolig: ${p.address}; type ${p.property_type ?? 'ukendt'}; ${p.area_m2 ?? '?'} m²; ${p.rooms ?? '?'} værelser; købt ${p.purchase_date ? dkDate(p.purchase_date) : 'ukendt dato'} for ${p.purchase_price ? kr(p.purchase_price) : 'ukendt pris'}; stand ${p.condition ?? 'ukendt'}; energimærke ${p.energy_label ?? 'ukendt'}.`);
  const [{ data: vals }, { data: loans }, { data: pols }, { data: docs }] = await Promise.all([
    sb.from('property_valuations').select('kind, estimate, low, high, source, valuation_date').eq('property_id', p.id).order('valuation_date', { ascending: false }).limit(5),
    sb.from('mortgage_loans').select('lender, lender_kind, loan_type, balance, interest_rate, contribution_rate, amortization, term_years, monthly_payment').eq('property_id', p.id),
    sb.from('insurance_policies').select('insurer, policy_type, annual_premium, deductible, renewal_date, coverage').eq('property_id', p.id),
    sb.from('documents').select('title, category, analysis_summary').eq('member_id', memberId).eq('ai_analysis_allowed', true).eq('analysis_status', 'done').limit(8),
  ]);
  lines.push(vals?.length ? 'Vurderinger: ' + vals.map((v) => `${v.kind} ${kr(v.estimate)}${v.low && v.high ? ` (interval ${kr(v.low)}–${kr(v.high)})` : ''}, kilde ${v.source}, ${dkDate(v.valuation_date)}`).join(' | ') : 'Vurderinger: ingen registreret.');
  lines.push(loans?.length ? 'Lån: ' + loans.map((l) => `${l.lender ?? 'ukendt långiver'} ${l.loan_type ?? ''} restgæld ${kr(l.balance)}, rente ${l.interest_rate ?? '?'} %, bidrag ${l.contribution_rate ?? '?'} %, ydelse ${kr(l.monthly_payment)}/md.`).join(' | ') : 'Lån: ingen registreret.');
  lines.push(pols?.length ? 'Forsikringer: ' + pols.map((x) => `${x.insurer ?? '?'} ${x.policy_type ?? ''} præmie ${kr(x.annual_premium)}/år, selvrisiko ${kr(x.deductible)}, fornyes ${x.renewal_date ? dkDate(x.renewal_date) : 'ukendt'}`).join(' | ') : 'Forsikringer: ingen registreret.');
  if (docs?.length) lines.push('Dokumentresuméer (AI-genererede, med medlemmets samtykke):\n' + docs.map((d) => `- ${d.title} (${d.category}): ${(d.analysis_summary ?? '').slice(0, 600)}`).join('\n'));
  lines.push('Markedsdata: ingen datakilde er aktiv. Du må ikke angive markedspriser, handler eller udvikling i området.');
  return lines.join('\n');
}
