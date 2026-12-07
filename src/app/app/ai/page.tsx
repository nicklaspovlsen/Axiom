import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { aiAvailable } from '@/lib/ai';
import { getSetting } from '@/lib/settings';
import { dkDate } from '@/lib/format';
import ChatClient from '@/components/ChatClient';
import { grantAiConsent } from './actions';

export const metadata = { title: 'AXIOM AI' };

export default async function AiPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const s = await requireMember();
  const sp = await searchParams;
  const sb = await supabaseServer();
  const enabled = await getSetting<boolean>('ai.enabled', true);
  const available = aiAvailable();
  const { data: consent } = await sb.from('consents').select('granted, revoked_at').eq('member_id', s.memberId).eq('kind', 'ai_processing').order('granted_at', { ascending: false }).limit(1).maybeSingle();
  const hasConsent = Boolean(consent?.granted && !consent.revoked_at);
  const { data: convs } = await sb.from('ai_conversations').select('id, title, created_at').eq('member_id', s.memberId).order('created_at', { ascending: false }).limit(15);
  let initial: { role: 'user' | 'assistant'; content: string }[] = [];
  if (sp.c) {
    const { data } = await sb.from('ai_messages').select('role, content').eq('conversation_id', sp.c).order('created_at');
    initial = (data ?? []) as typeof initial;
  }
  const reason = !enabled ? 'AXIOM AI er slået fra' : !available ? 'AXIOM AI er ikke aktiveret endnu' : !hasConsent ? 'Giv samtykke for at bruge AXIOM AI' : undefined;

  return (
    <>
      <h1>AXIOM AI</h1>
      <p className="sub">Din personlige boligassistent. Den svarer ud fra det, du selv har registreret.</p>
      {!enabled && <div className="banner">AXIOM AI er midlertidigt slået fra af AXIOM.</div>}
      {enabled && !available && <div className="banner">AXIOM AI er endnu ikke koblet til en AI-udbyder. Du kan se, hvordan den kommer til at fungere, men den kan ikke svare endnu.</div>}
      {enabled && available && !hasConsent && (
        <div className="panel">
          <h2>Samtykke til AI-behandling</h2>
          <p>For at svare på dine spørgsmål sender AXIOM AI dine registrerede boligoplysninger (bolig, vurderinger, lån og forsikringer) til en AI-udbyder. Du kan trække samtykket tilbage under Indstillinger.</p>
          <form action={grantAiConsent}><button className="btn" type="submit">Jeg giver samtykke</button></form>
        </div>
      )}
      <div className="grid2" style={{ gridTemplateColumns: '1fr 240px', alignItems: 'start' }}>
        <ChatClient key={sp.c ?? 'ny'} conversationId={sp.c} initial={initial} disabledReason={reason} />
        <div className="panel">
          <h3>Samtaler</h3>
          <p><Link className="link-quiet" href="/app/ai">Ny samtale</Link></p>
          <ul className="list">{(convs ?? []).map((c) => <li key={c.id}><Link href={`/app/ai?c=${c.id}`}>{c.title ?? 'Samtale'}<br /><small className="muted">{dkDate(c.created_at)}</small></Link></li>)}</ul>
        </div>
      </div>
    </>
  );
}
