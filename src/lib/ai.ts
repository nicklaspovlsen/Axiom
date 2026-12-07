import 'server-only';
import { env } from '@/lib/env';

export interface ChatMessage { role: 'user' | 'assistant'; content: string }

export function aiAvailable(): boolean {
  if (env.aiProvider === 'anthropic') return Boolean(env.anthropicKey);
  if (env.aiProvider === 'openai') return Boolean(env.openaiKey && env.openaiModel);
  return false;
}

// Udbyder-uafhængig kald via fetch. Intet SDK, så udbyderen kan skiftes med miljøvariabler.
export async function aiComplete(system: string, messages: ChatMessage[]): Promise<string> {
  if (env.aiProvider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.anthropicModel, max_tokens: 1200, system, messages }),
    });
    if (!r.ok) throw new Error(`AI-udbyder svarede ${r.status}`);
    const j = await r.json();
    return (j.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('\n');
  }
  if (env.aiProvider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.openaiKey}` },
      body: JSON.stringify({ model: env.openaiModel, messages: [{ role: 'system', content: system }, ...messages] }),
    });
    if (!r.ok) throw new Error(`AI-udbyder svarede ${r.status}`);
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  }
  throw new Error('AI er ikke konfigureret');
}

export const AI_SYSTEM_BASE = `Du er AXIOM AI, en dansk boligassistent for medlemmer af AXIOM.
Regler:
- Svar på dansk, kort og konkret.
- Brug kun oplysninger fra "MEDLEMSDATA" nedenfor og almen viden. Opfind aldrig tal, handler, priser eller dokumentindhold.
- Mærk tydeligt hvad der er FAKTA (fra medlemmets egne data, med kilde), ESTIMAT (med usikkerhed) og ANBEFALING.
- Hvis data mangler, så sig det og spørg efter det i stedet for at gætte.
- Du giver ikke juridisk, finansiel eller forsikringsmæssig rådgivning. Ved spørgsmål der kræver det, henvis til en kvalificeret rådgiver og tilbyd at oprette en henvendelse.
- Du kan ikke foretage handlinger (ændre lån, policer eller bestille noget). Sig det, hvis du bliver bedt om det.`;

// Analyse af et enkelt dokument. Anthropic understøtter PDF og billeder direkte; ellers kun tekstfiler.
export async function aiAnalyzeFile(system: string, instruction: string, file: { mime: string; data: Buffer }): Promise<string> {
  const isText = file.mime.startsWith('text/');
  if (env.aiProvider === 'anthropic') {
    const b64 = file.data.toString('base64');
    let block: Record<string, unknown>;
    if (file.mime === 'application/pdf') block = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } };
    else if (file.mime.startsWith('image/')) block = { type: 'image', source: { type: 'base64', media_type: file.mime, data: b64 } };
    else if (isText) block = { type: 'text', text: file.data.toString('utf8').slice(0, 60000) };
    else throw new Error('Filtypen kan ikke analyseres');
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.anthropicModel, max_tokens: 1500, system, messages: [{ role: 'user', content: [block, { type: 'text', text: instruction }] }] }),
    });
    if (!r.ok) throw new Error(`AI-udbyder svarede ${r.status}`);
    const j = await r.json();
    return (j.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('\n');
  }
  if (env.aiProvider === 'openai' && isText) {
    return aiComplete(system, [{ role: 'user', content: `${instruction}\n\n---\n${file.data.toString('utf8').slice(0, 60000)}` }]);
  }
  throw new Error('Filtypen kan ikke analyseres med den valgte AI-udbyder');
}
