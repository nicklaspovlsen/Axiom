import { env, integrationStatuses } from '@/lib/env';

export const metadata = { title: 'Opsætning' };

export default function Setup() {
  const core: [string, boolean][] = [
    ['NEXT_PUBLIC_SUPABASE_URL', !!env.supabaseUrl],
    ['NEXT_PUBLIC_SUPABASE_ANON_KEY', !!env.supabaseAnon],
    ['SUPABASE_SERVICE_ROLE_KEY', !!env.supabaseService],
    ['NEXT_PUBLIC_SITE_URL', !!process.env.NEXT_PUBLIC_SITE_URL],
  ];
  return (
    <div className="wrap" style={{ padding: '64px 24px', maxWidth: 760 }}>
      <h1 style={{ fontSize: '2.4rem' }}>Opsætning mangler</h1>
      <p>Platformen kan ikke starte login og database, før Supabase er koblet til. Kopiér <code>.env.example</code> til <code>.env.local</code>, udfyld nøglerne og kør migrationerne i <code>supabase/migrations</code>.</p>
      <div className="panel"><h2>Påkrævet</h2>
        <ul className="list">{core.map(([k, ok]) => <li key={k}><code>{k}</code><span className={`tag ${ok ? 'active' : 'pending'}`}>{ok ? 'Sat' : 'Mangler'}</span></li>)}</ul></div>
      <div className="panel"><h2>Integrationer (valgfrie)</h2>
        <ul className="list">{integrationStatuses().map((i) => <li key={i.key}><span>{i.key}</span><span className={`tag ${i.state === 'active' ? 'active' : i.state === 'pending_config' ? 'pending' : 'off'}`}>{i.state === 'active' ? 'Aktiv' : i.state === 'pending_config' ? 'Afventer konfiguration' : 'Ikke bygget'}</span></li>)}</ul></div>
    </div>
  );
}
