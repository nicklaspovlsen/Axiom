import { supabaseServer } from '@/lib/supabase/server';

export async function logAudit(actorId: string, action: string, entity?: string, entityId?: string, details: Record<string, unknown> = {}) {
  const sb = await supabaseServer();
  await sb.from('audit_logs').insert({ actor_id: actorId, action, entity, entity_id: entityId, details });
}
