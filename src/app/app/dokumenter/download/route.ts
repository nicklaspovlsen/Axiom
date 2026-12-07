import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';

// Kort signeret link, genereret under medlemmets egen session (RLS afgør adgang). Dokumenter er aldrig offentlige.
export async function GET(req: Request) {
  const s = await getSession();
  const id = new URL(req.url).searchParams.get('id');
  if (!s || !id) return NextResponse.json({ error: 'Ikke fundet' }, { status: 404 });
  const sb = await supabaseServer();
  const { data: d } = await sb.from('documents').select('storage_path, title').eq('id', id).eq('member_id', s.memberId).maybeSingle();
  if (!d) return NextResponse.json({ error: 'Ikke fundet' }, { status: 404 });
  const { data } = await sb.storage.from('documents').createSignedUrl(d.storage_path, 60, { download: true });
  if (!data?.signedUrl) return NextResponse.json({ error: 'Kunne ikke hente fil' }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
