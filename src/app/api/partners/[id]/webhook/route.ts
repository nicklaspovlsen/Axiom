import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { supabaseService } from '@/lib/supabase/admin';
import { partnerLink, secretName, type PartnerLike } from '@/lib/connectors';

// Indgående statusopdateringer fra en partner. Body: { referral_id, status, external_ref? }.
// Signatur: header x-axiom-signature = sha256=HMAC(body, PARTNER_<PRÆFIKS>_WEBHOOK_SECRET).
const ALLOWED = ['in_contact', 'offer_received', 'completed', 'declined'];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = supabaseService();
  const { data: p } = await sb.from('partners').select('*').eq('id', id).maybeSingle();
  if (!p || partnerLink(p as PartnerLike).state !== 'active') return NextResponse.json({ error: 'not_configured' }, { status: 404 });
  const raw = await req.text();
  const expected = createHmac('sha256', process.env[secretName(p.env_prefix)]!).update(raw).digest('hex');
  const got = (req.headers.get('x-axiom-signature') ?? '').replace(/^sha256=/, '');
  const a = Buffer.from(expected), b = Buffer.from(got);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: 'bad_signature' }, { status: 401 });
  let j: { referral_id?: string; status?: string; external_ref?: string };
  try { j = JSON.parse(raw); } catch { return NextResponse.json({ error: 'bad_json' }, { status: 400 }); }
  if (!j.referral_id || !j.status || !ALLOWED.includes(j.status)) return NextResponse.json({ error: 'bad_payload' }, { status: 400 });
  const { data, error } = await sb.from('partner_referrals').update({ status: j.status, external_ref: j.external_ref ?? null, updated_at: new Date().toISOString() })
    .eq('id', j.referral_id).eq('partner_id', id).select('id');
  if (error || !data?.length) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
