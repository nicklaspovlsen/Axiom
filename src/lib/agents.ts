import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { aiAvailable, aiComplete } from '@/lib/ai';
import { AREAS, CATS, buildSections, priceIndex } from '@/lib/market';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Agent { id: string; name: string; region_codes: string[]; categories: string[]; instruction: string | null; use_ai: boolean; interval_days: number; publish_mode: 'draft' | 'auto'; enabled: boolean; last_run_at: string | null }

const monthStart = () => { const d = new Date(); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); return d.toISOString(); };

export async function runAgent(sb: SupabaseClient, agent: Agent) {
  const log = async (status: 'ok' | 'skipped' | 'error', message: string, report_ids: string[] = [], used_ai = false) => {
    await sb.from('agent_runs').insert({ agent_id: agent.id, status, message, report_ids, used_ai });
    if (status !== 'error') await sb.from('ai_agents').update({ last_run_at: new Date().toISOString() }).eq('id', agent.id);
    return { status, message };
  };
  const areas = agent.region_codes.filter((c) => AREAS.some(([k]) => k === c));
  const cats = agent.categories.filter((c) => CATS.some(([k]) => k === c));
  if (!areas.length || !cats.length) return log('skipped', 'Agenten mangler område eller ejendomskategori.');

  const rows = await priceIndex(areas, cats);
  if (!rows || !rows.length) return log('error', 'Kunne ikke hente tal fra Danmarks Statistik.');
  const today = new Date().toISOString().slice(0, 10);
  const sections: { heading: string; body: string; source: string; source_date: string }[] = buildSections(rows, areas, cats, today);
  if (!sections.length) return log('error', 'Ingen tal at skrive en rapport af.');

  let usedAi = false; let note = '';
  if (agent.use_ai) {
    const { data: cap } = await sb.from('admin_settings').select('value').eq('key', 'agents.monthly_ai_runs_cap').maybeSingle();
    const limit = typeof cap?.value === 'number' ? cap.value : null;
    const { count } = await sb.from('agent_runs').select('id', { count: 'exact', head: true }).eq('used_ai', true).gte('created_at', monthStart());
    if (!aiAvailable()) note = ' AI er ikke aktiv, så rapporten er kun tal.';
    else if (limit != null && (count ?? 0) >= limit) note = ' Månedlig grænse for AI-kørsler er nået, så rapporten er kun tal.';
    else {
      try {
        const facts = sections.map((s) => `${s.heading}\n${s.body}`).join('\n\n');
        const text = await aiComplete(
          'Du skriver en kort, saglig dansk markedskommentar til boligejere. Brug KUN tallene i data. Opfind ikke tal, årsager eller prognoser. Skriv højst 120 ord. Ingen råd om køb, salg eller investering.' + (agent.instruction ? `\nEkstra instruks fra AXIOM: ${agent.instruction.slice(0, 600)}` : ''),
          [{ role: 'user', content: `DATA (Danmarks Statistik, EJ56):\n${facts}` }]
        );
        if (text.trim()) { sections.push({ heading: 'Kommentar (AI-genereret)', body: text.trim(), source: 'AI-sammenfatning af tallene ovenfor. Ikke rådgivning.', source_date: today }); usedAi = true; }
      } catch { note = ' AI-kommentaren kunne ikke hentes, så rapporten er kun tal.'; }
    }
  }
  const title = `Prisudvikling: ${areas.map((a) => AREAS.find(([k]) => k === a)?.[1]).join(', ')}`;
  const { data: rep, error } = await sb.from('market_reports').insert({
    member_id: null, region: areas.length === 1 ? AREAS.find(([k]) => k === areas[0])?.[1] : null, title, sections,
    status: agent.publish_mode === 'auto' ? 'published' : 'draft', published_at: agent.publish_mode === 'auto' ? new Date().toISOString() : null,
  }).select('id').single();
  if (error || !rep) return log('error', error?.message ?? 'Rapporten kunne ikke gemmes.');
  return log('ok', `${agent.publish_mode === 'auto' ? 'Rapport udgivet' : 'Kladde oprettet'}.${note}`, [rep.id], usedAi);
}
