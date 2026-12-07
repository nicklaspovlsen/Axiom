'use client';
import { useRef, useState } from 'react';

interface Msg { role: 'user' | 'assistant'; content: string }

export default function ChatClient({ conversationId, initial, disabledReason }: { conversationId?: string; initial: Msg[]; disabledReason?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [cid, setCid] = useState(conversationId);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const m = text.trim();
    if (!m || busy) return;
    setErr(null); setBusy(true); setText('');
    setMsgs((x) => [...x, { role: 'user', content: m }]);
    try {
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: m, conversationId: cid }) });
      const j = await r.json();
      if (!r.ok) setErr(j.error ?? 'Der opstod en fejl.');
      else { setCid(j.conversationId); setMsgs((x) => [...x, { role: 'assistant', content: j.reply }]); }
    } catch { setErr('Forbindelsen mislykkedes. Prøv igen.'); }
    setBusy(false);
    setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  return (
    <div className="panel">
      <div className="chat-full" aria-live="polite">
        {msgs.length === 0 && <div className="empty"><b>Stil dit første spørgsmål</b>Fx “Hvor meget friværdi har jeg?” eller “Kan du forklare min forsikringsdækning?”</div>}
        {msgs.map((m, i) => <div key={i} className={`bubble ${m.role === 'user' ? 'q' : 'a'}`} style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>)}
        {busy && <div className="bubble a muted">AXIOM AI skriver…</div>}
        <div ref={end} />
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      <form className="chat-input" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Skriv til AXIOM AI" placeholder={disabledReason ?? 'Skriv til AXIOM AI'} disabled={!!disabledReason} maxLength={4000} />
        <button className="btn" type="submit" disabled={busy || !!disabledReason}>Send</button>
      </form>
      <p className="muted" style={{ fontSize: '.82rem', marginTop: 12 }}>AXIOM AI kan tage fejl og giver ikke juridisk, finansiel eller forsikringsmæssig rådgivning. Tjek vigtige oplysninger, og tal med en rådgiver, når beslutningen er stor.</p>
    </div>
  );
}
