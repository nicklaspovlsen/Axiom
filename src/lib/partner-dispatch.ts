import { createHmac } from 'crypto';
import { supabaseService } from '@/lib/supabase/admin';
import { partnerLink, keyName, secretName, type PartnerLike } from '@/lib/connectors';

/* eslint-disable @typescript-eslint/no-explicit-any */
// Sender en henvisning til en partner med aktiv webhook-kobling. Sender KUN felter medlemmet har samtykket til.
// Fejler stille (gemmer fejlen på henvisningen), så medlemmets anmodning aldrig går tabt.
export async function dispatchReferral(referralId: string): Promise<void> {
  try {
    const sb = supabaseService();
    const { data: r } = await sb.from('partner_referrals').select('*, consents(shared_fields, granted, revoked_at)').eq('id', referralId).single();
    if (!r || !r.partner_id) return;
    const { data: p } = await sb.from('partners').select('*').eq('id', r.partner_id).single();
    if (!p) return;
    const link = partnerLink(p as PartnerLike);
    if (link.state !== 'active') return; // manuel håndtering i admin
    const c = (r as any).consents;
    if (!c?.granted || c?.revoked_at) return;
    const fields: string[] = c.shared_fields ?? [];

    const { data: m } = await sb.from('members').select('id, user_id, profiles(full_name, phone)').eq('id', r.member_id).single();
    const { data: prop } = await sb.from('properties').select('address, postal_code, city, property_type, area_m2, rooms, year_built').eq('member_id', r.member_id).eq('is_primary', true).maybeSingle();
    let email: string | null = null;
    if (fields.includes('email') && (m as any)?.user_id) email = (await sb.auth.admin.getUserById((m as any).user_id)).data.user?.email ?? null;
    const prof = (m as any)?.profiles;
    const payload = {
      event: 'referral.created', referral_id: r.id, category: r.category, request_type: r.request_type, message: r.message, created_at: r.created_at,
      member: {
        name: fields.includes('name') ? prof?.full_name ?? null : null,
        email, phone: fields.includes('phone') ? prof?.phone ?? null : null,
      },
      property: fields.includes('address') ? prop ?? null : null,
    };
    const body = JSON.stringify(payload);
    const prefix = p.env_prefix as string;
    const sig = createHmac('sha256', process.env[secretName(prefix)]!).update(body).digest('hex');
    const res = await fetch(p.webhook_url, {
      method: 'POST', body,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env[keyName(prefix)]}`, 'x-axiom-signature': `sha256=${sig}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Partner svarede ${res.status}`);
    await sb.from('partner_referrals').update({ status: 'sent', delivered_at: new Date().toISOString(), delivery_error: null, updated_at: new Date().toISOString() }).eq('id', r.id);
  } catch (e) {
    try { await supabaseService().from('partner_referrals').update({ delivery_error: String((e as Error).message).slice(0, 300) }).eq('id', referralId); } catch { /* ignorer */ }
  }
}
