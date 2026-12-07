'use server';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';

export async function grantAiConsent() {
  const s = await requireMember();
  const sb = await supabaseServer();
  await sb.from('consents').insert({ member_id: s.memberId, kind: 'ai_processing', granted: true, text_version: 'udkast' });
  revalidatePath('/app/ai');
}
