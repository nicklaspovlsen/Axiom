import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { str } from '@/lib/format';
import { supabaseConfigured } from '@/lib/env';

export const metadata = { title: 'Kontakt' };

async function send(formData: FormData) {
  'use server';
  const name = str(formData.get('name')); const email = str(formData.get('email')); const message = str(formData.get('message'));
  if (!name || !email || !message) redirect('/kontakt?fejl=1');
  const sb = await supabaseServer();
  const { error } = await sb.from('contact_requests').insert({ name, email, message });
  redirect(error ? '/kontakt?fejl=1' : '/kontakt?sendt=1');
}

export default async function Kontakt({ searchParams }: { searchParams: Promise<{ sendt?: string; fejl?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>Taler du hellere med et menneske?</h1><p className="lede muted">Skriv til os. Vi læser alle henvendelser og svarer så hurtigt, vi kan.</p></div></div>
      <section><div className="wrap">
        {!supabaseConfigured() && <div className="banner">Databasen er ikke koblet til endnu, så formularen kan ikke sende.</div>}
        {sp.sendt && <div className="ok">Tak. Din besked er modtaget.</div>}
        {sp.fejl && <div className="err">Beskeden kunne ikke sendes. Tjek felterne, og prøv igen.</div>}
        <form action={send} style={{ maxWidth: 520 }}>
          <label className="fld">Navn<input name="name" autoComplete="name" required /></label>
          <label className="fld">E-mail<input name="email" type="email" autoComplete="email" required /></label>
          <label className="fld">Besked<textarea name="message" rows={6} required /></label>
          <button className="btn" type="submit">Send besked</button>
        </form>
      </div></section>
    </>
  );
}
