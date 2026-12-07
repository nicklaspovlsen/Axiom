import { notFound } from 'next/navigation';
import { supabaseConfigured } from '@/lib/env';
import { getSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// Disposition for hvert dokument. Selve teksten skal skrives og godkendes af en jurist.
const DOCS: Record<string, { key: string; title: string; covers: string[] }> = {
  medlemsbetingelser: { key: 'terms', title: 'Medlemsbetingelser', covers: ['Parternes identitet og ydelsens indhold', 'Pris, betaling, prisændringer og prøveperiode', 'Opsigelse og eventuelle bindingsperioder', 'Anciennitet og eventuelle salgsfordele (konfigureres, ikke garanteret)', 'Ansvarsbegrænsning og klageadgang', 'Ændring af vilkår'] },
  privatlivspolitik: { key: 'privacy', title: 'Privatlivspolitik', covers: ['Dataansvarlig og kontaktoplysninger', 'Hvilke personoplysninger der behandles og til hvilket formål', 'Retsgrundlag og samtykker', 'Modtagere, databehandlere og samarbejdspartnere', 'AI-behandling af dokumenter, kun efter dit samtykke', 'Opbevaringsperioder', 'Dine rettigheder: indsigt, eksport, berigtigelse og sletning', 'Klageadgang (Datatilsynet)'] },
  cookiepolitik: { key: 'cookies', title: 'Cookiepolitik', covers: ['Hvilke cookies der bruges (nødvendige, statistik, marketing)', 'Formål og levetid', 'Hvordan samtykke gives og trækkes tilbage'] },
  handelsbetingelser: { key: 'sales_terms', title: 'Handelsbetingelser', covers: ['Abonnementets vilkår og betaling', 'Fortrydelsesret', 'Betalingsfejl og genforsøg', 'Vilkår for mæglerydelser og salg, herunder omkostninger og salær'] },
  partneroplysninger: { key: 'partners', title: 'Partneroplysninger', covers: ['Hvilke samarbejdspartnere AXIOM har aftaler med', 'Hvordan AXIOM modtager betaling fra partnere (fast beløb, pr. henvisning, ved gennemført kundeforhold)', 'Hvornår og hvordan dine oplysninger deles, kun efter samtykke'] },
  'automatiserede-estimater': { key: 'automated_estimates', title: 'Information om automatiserede estimater', covers: ['Hvordan et estimat beregnes og hvilke data det bygger på', 'Usikkerhed og intervaller', 'Forskellen på automatisk estimat og en vurdering fra en ejendomsmægler', 'Datakilder og opdateringsdato'] },
};

export default async function Legal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS[slug];
  if (!doc) notFound();
  const status = supabaseConfigured()
    ? await getSetting<Record<string, string>>('legal.status', {})
    : {};
  const isDraft = (status[doc.key] ?? 'draft') !== 'approved';
  return (
    <>
      <div className="page-head"><div className="wrap"><h1>{doc.title}</h1></div></div>
      <section><div className="wrap prose">
        {isDraft && <div className="notice"><b>Udkast.</b> Dette dokument er ikke professionelt gennemgået og godkendt og må ikke betragtes som gældende vilkår.</div>}
        <p>Dokumentet skal som minimum dække:</p>
        <ul>{doc.covers.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="muted">Den endelige tekst indsættes, når den er skrevet og godkendt af en jurist.</p>
      </div></section>
    </>
  );
}
