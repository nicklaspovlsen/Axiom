import { NextResponse } from 'next/server';
import { supabaseService } from '@/lib/supabase/admin';
import { runAgent, type Agent } from '@/lib/agents';

// Kaldes dagligt af Vercel Cron. Kører de agenter, hvis interval er gået. Kræver CRON_SECRET.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET mangler' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const sb = supabaseService();
  const { data } = await sb.from('ai_agents').select('*').eq('enabled', true);
  const ran: string[] = [];
  for (const a of (data ?? []) as Agent[]) {
    const due = !a.last_run_at || Date.now() - new Date(a.last_run_at).getTime() >= a.interval_days * 86400000 - 3600000;
    if (due) { await runAgent(sb, a); ran.push(a.name); }
  }
  return NextResponse.json({ ran });
}
