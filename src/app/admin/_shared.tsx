import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

// Afslutter en server action: revaliderer siden og sender brugeren tilbage med en besked.
export function done(path: string, opts: { ok?: string; err?: string } = {}): never {
  revalidatePath(path);
  const q = new URLSearchParams();
  if (opts.err) q.set('err', opts.err);
  else if (opts.ok) q.set('ok', opts.ok);
  const qs = q.toString();
  redirect(qs ? `${path}?${qs}` : path);
}

export type Flash = { ok?: string; err?: string };

export async function readFlash(sp: Promise<Record<string, string | string[] | undefined>>): Promise<Flash> {
  const p = await sp;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { ok: one(p.ok), err: one(p.err) };
}

export function FlashMessage({ flash }: { flash: Flash }) {
  if (flash.err) return <div className="err" role="alert">{flash.err}</div>;
  if (flash.ok) return <div className="ok" role="status">{flash.ok}</div>;
  return null;
}

export const dbErr = (e: { message: string }) => `Databasefejl: ${e.message}`;
