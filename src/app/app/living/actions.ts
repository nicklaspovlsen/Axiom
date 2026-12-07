'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { primaryProperty } from '@/lib/referrals';
import { toOre, str } from '@/lib/format';
import { logAudit } from '@/lib/audit';

const BASE = '/app/living';
const STATUSES = ['idea', 'planning', 'in_progress', 'completed'];
const safeBack = (b: string | null) => (b && (b === BASE || b.startsWith(`${BASE}/`) || b.startsWith(`${BASE}?`)) && !b.includes('//') ? b : BASE);
const done = (back: string, ok?: string, fejl?: string): never => {
  revalidatePath(BASE);
  revalidatePath(back.split('?')[0]);
  const path = back.split('#')[0].split('?')[0];
  redirect(`${path}?${ok ? `ok=${encodeURIComponent(ok)}` : `fejl=${encodeURIComponent(fejl ?? 'Noget gik galt')}`}`);
};

export async function toggleSaved(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const back = safeBack(str(fd.get('back')));
  const articleId = str(fd.get('article_id'));
  if (!articleId) return done(back, undefined, 'Artikel mangler.');
  const { data: ex } = await sb.from('saved_inspiration').select('article_id').eq('member_id', s.memberId).eq('article_id', articleId).maybeSingle();
  const { error } = ex
    ? await sb.from('saved_inspiration').delete().eq('member_id', s.memberId).eq('article_id', articleId)
    : await sb.from('saved_inspiration').insert({ member_id: s.memberId, article_id: articleId });
  if (error) return done(back, undefined, error.message);
  return done(back, ex ? 'Fjernet fra dine gemte.' : 'Gemt.');
}

export async function saveProject(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const title = str(fd.get('title'));
  if (!title) return done(BASE, undefined, 'Giv projektet en titel.');
  const status = String(fd.get('status') ?? 'idea');
  if (!STATUSES.includes(status)) return done(BASE, undefined, 'Ugyldig status.');
  const prop = await primaryProperty(sb, s.memberId);
  const row = {
    title, category: str(fd.get('category')), status, budget: toOre(str(fd.get('budget'))), actual_cost: toOre(str(fd.get('actual_cost'))),
    completed_on: status === 'completed' ? str(fd.get('completed_on')) : null, notes: str(fd.get('notes')),
  };
  const id = str(fd.get('id'));
  const { error } = id
    ? await sb.from('renovation_projects').update(row).eq('id', id).eq('member_id', s.memberId)
    : await sb.from('renovation_projects').insert({ ...row, member_id: s.memberId, property_id: prop?.id ?? null });
  if (error) return done(BASE, undefined, error.message);
  await logAudit(s.userId, id ? 'renovation.update' : 'renovation.create', 'renovation_projects', id ?? undefined);
  return done(BASE, id ? 'Projektet er opdateret.' : 'Projektet er tilføjet.');
}

export async function deleteProject(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const id = str(fd.get('id'));
  if (!id) return done(BASE, undefined, 'Projekt mangler.');
  const { error } = await sb.from('renovation_projects').delete().eq('id', id).eq('member_id', s.memberId);
  if (error) return done(BASE, undefined, error.message);
  await logAudit(s.userId, 'renovation.delete', 'renovation_projects', id);
  return done(BASE, 'Projektet er slettet.');
}

export async function uploadInspirationImage(fd: FormData) {
  const s = await requireMember();
  const sb = await supabaseServer();
  const f = fd.get('image');
  if (!(f instanceof File) || f.size === 0) return done(BASE, undefined, 'Vælg et billede.');
  if (!f.type.startsWith('image/')) return done(BASE, undefined, 'Filen skal være et billede.');
  if (f.size > 10 * 1024 * 1024) return done(BASE, undefined, 'Billedet må højst være 10 MB.');
  const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'billede';
  const path = `${s.memberId}/living/${Date.now()}-${safe}`;
  const { error } = await sb.storage.from('documents').upload(path, f, { contentType: f.type, upsert: false });
  if (error) return done(BASE, undefined, error.message);
  await logAudit(s.userId, 'living.image_upload', 'storage', undefined, { path });
  return done(BASE, 'Billedet er uploadet.');
}
