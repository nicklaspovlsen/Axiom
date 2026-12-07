import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { aiAvailable, aiComplete, AI_SYSTEM_BASE } from '@/lib/ai';
import { buildMemberContext } from '@/lib/ai-context';
import { getSetting } from '@/lib/settings';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const s = await getSession();
  if (!s || !s.onboardingCompleted) return NextResponse.json({ error: 'Ikke logget ind' }, { status: 401 });
  if (!(await getSetting<boolean>('ai.enabled', true))) return NextResponse.json({ error: 'AXIOM AI er slået fra.' }, { status: 503 });
  if (!aiAvailable()) return NextResponse.json({ error: 'AXIOM AI er ikke konfigureret endnu (mangler AI-udbyder og nøgle).' }, { status: 503 });

  const sb = await supabaseServer();
  const { data: consent } = await sb.from('consents').select('granted, revoked_at').eq('member_id', s.memberId).eq('kind', 'ai_processing').order('granted_at', { ascending: false }).limit(1).maybeSingle();
  if (!consent?.granted || consent.revoked_at) return NextResponse.json({ error: 'Du skal give samtykke til AI-behandling først.', needConsent: true }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { message?: string; conversationId?: string } | null;
  const message = body?.message?.trim().slice(0, 4000);
  if (!message) return NextResponse.json({ error: 'Tom besked' }, { status: 400 });

  // Enkel begrænsning mod misbrug: højst 40 beskeder i timen pr. medlem
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data: convs } = await sb.from('ai_conversations').select('id').eq('member_id', s.memberId);
  const ids = (convs ?? []).map((c) => c.id);
  if (ids.length) {
    const { count } = await sb.from('ai_messages').select('id', { count: 'exact', head: true }).in('conversation_id', ids).eq('role', 'user').gte('created_at', since);
    if ((count ?? 0) >= 40) return NextResponse.json({ error: 'Du har sendt mange beskeder i timen. Prøv igen om lidt.' }, { status: 429 });
  }

  let conversationId = body?.conversationId;
  if (conversationId) {
    const { data: own } = await sb.from('ai_conversations').select('id').eq('id', conversationId).maybeSingle();
    if (!own) conversationId = undefined;
  }
  if (!conversationId) {
    const { data: c, error } = await sb.from('ai_conversations').insert({ member_id: s.memberId, title: message.slice(0, 60) }).select('id').single();
    if (error || !c) return NextResponse.json({ error: 'Samtalen kunne ikke oprettes' }, { status: 500 });
    conversationId = c.id;
  }

  const { data: hist } = await sb.from('ai_messages').select('role, content').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(12);
  const history = (hist ?? []).reverse() as { role: 'user' | 'assistant'; content: string }[];
  await sb.from('ai_messages').insert({ conversation_id: conversationId, role: 'user', content: message });

  try {
    const note = await getSetting<string>('ai.system_note', '');
    const system = `${AI_SYSTEM_BASE}${note ? `\n\n${note}` : ''}\n\n${await buildMemberContext(s.memberId)}`;
    const reply = await aiComplete(system, [...history, { role: 'user', content: message }]);
    await sb.from('ai_messages').insert({ conversation_id: conversationId, role: 'assistant', content: reply });
    return NextResponse.json({ conversationId, reply });
  } catch (e) {
    return NextResponse.json({ error: 'AXIOM AI kunne ikke svare lige nu. Prøv igen om lidt.', conversationId }, { status: 502 });
  }
}
