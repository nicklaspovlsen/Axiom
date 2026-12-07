import PublicShell from '@/components/PublicShell';
export const metadata = { title: 'Bekræft din e-mail' };
export default function Bekraeft() {
  return (
    <PublicShell>
      <div className="auth-box"><h1>Tjek din e-mail</h1>
        <p>Vi har sendt et link til at bekræfte din e-mail. Når du klikker på det, fortsætter du med din onboarding.</p></div>
    </PublicShell>
  );
}
