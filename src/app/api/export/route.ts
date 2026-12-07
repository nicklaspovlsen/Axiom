import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: 'Login kræves' }, { status: 401 });
  const sb = await supabaseServer();
  const m = s.memberId;

  const [profile, member, properties, documents, consents, recommendations, savings, referrals, notifications, conversations] = await Promise.all([
    sb.from('profiles').select('*').eq('id', s.userId).maybeSingle(),
    sb.from('members').select('*').eq('id', m).maybeSingle(),
    sb.from('properties').select('*').eq('member_id', m),
    sb.from('documents').select('id, property_id, category, title, mime_type, size_bytes, ai_analysis_allowed, analysis_status, created_at').eq('member_id', m),
    sb.from('consents').select('*').eq('member_id', m),
    sb.from('recommendations').select('*').eq('member_id', m),
    sb.from('savings').select('*').eq('member_id', m),
    sb.from('partner_referrals').select('*').eq('member_id', m),
    sb.from('notifications').select('*').eq('member_id', m),
    sb.from('ai_conversations').select('*').eq('member_id', m),
  ]);
  const propIds = (properties.data ?? []).map((p) => p.id);
  const convIds = (conversations.data ?? []).map((c) => c.id);
  const [valuations, loans, policies, messages] = await Promise.all([
    propIds.length ? sb.from('property_valuations').select('*').in('property_id', propIds) : Promise.resolve({ data: [] }),
    propIds.length ? sb.from('mortgage_loans').select('*').in('property_id', propIds) : Promise.resolve({ data: [] }),
    propIds.length ? sb.from('insurance_policies').select('*').in('property_id', propIds) : Promise.resolve({ data: [] }),
    convIds.length ? sb.from('ai_messages').select('*').in('conversation_id', convIds).order('created_at') : Promise.resolve({ data: [] }),
  ]);

  const msgs = (messages.data ?? []) as { conversation_id: string }[];
  const body = {
    exported_at: new Date().toISOString(),
    email: s.email,
    profile: profile.data,
    member: member.data,
    properties: properties.data ?? [],
    valuations: valuations.data ?? [],
    loans: loans.data ?? [],
    policies: policies.data ?? [],
    documents: documents.data ?? [],
    consents: consents.data ?? [],
    recommendations: recommendations.data ?? [],
    savings: savings.data ?? [],
    referrals: referrals.data ?? [],
    notifications: notifications.data ?? [],
    ai_conversations: (conversations.data ?? []).map((c) => ({ ...c, messages: msgs.filter((x) => x.conversation_id === c.id) })),
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="axiom-mine-data.json"',
      'Cache-Control': 'no-store',
    },
  });
}
