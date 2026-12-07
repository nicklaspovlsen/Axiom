'use server';
import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { str } from '@/lib/format';

export async function markRead(formData: FormData) {
  const s = await requireMember();
  const id = str(formData.get('id'));
  if (!id) return;
  const sb = await supabaseServer();
  await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('member_id', s.memberId).is('read_at', null);
  revalidatePath('/app/notifikationer');
  revalidatePath('/app', 'layout');
}

export async function markAllRead() {
  const s = await requireMember();
  const sb = await supabaseServer();
  await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('member_id', s.memberId).is('read_at', null);
  revalidatePath('/app/notifikationer');
  revalidatePath('/app', 'layout');
}
