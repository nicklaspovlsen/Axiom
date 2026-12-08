export const metadata = { title: 'Ingen forbindelse' };
export default function Offline() {
  return (
    <main className="wrap" style={{ padding: '96px 0', textAlign: 'center' }}>
      <h1>Ingen forbindelse</h1>
      <p>AXIOM kan ikke hente dine oplysninger uden internet. Dine data gemmes ikke på telefonen. Prøv igen, når du har forbindelse.</p>
      <a className="btn" href="/app">Prøv igen</a>
    </main>
  );
}
