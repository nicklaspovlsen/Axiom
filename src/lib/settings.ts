import { supabaseServer } from '@/lib/supabase/server';

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const sb = await supabaseServer();
  const { data } = await sb.from('admin_settings').select('value').eq('key', key).maybeSingle();
  return (data?.value as T) ?? fallback;
}
