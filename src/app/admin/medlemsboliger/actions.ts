'use server';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { logAudit } from '@/lib/audit';
import { str } from '@/lib/format';

export async function setInterestStatus(fd: FormData) {
  const s = await requireStaff();
  const id = str(fd.get('id')); const status = str(fd.get('status'));
  if (!id || !status || !['new', 'in_contact', 'closed', 'declined'].includes(status)) return;
  const sb = await supabaseServer();
  await sb.from('listing_interests').update({ status }).eq('id', id);
  await logAudit(s.userId, 'listing_interest.status', 'listing_interests', id, { status });
  revalidatePath('/admin/medlemsboliger');
}
