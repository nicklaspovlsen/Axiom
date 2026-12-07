// Central læsning af miljøvariabler. Ingen integration regnes som aktiv, før dens nøgler faktisk er sat.
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  supabaseService: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  stripeSecret: process.env.STRIPE_SECRET_KEY ?? '',
  stripeWebhook: process.env.STRIPE_WEBHOOK_SECRET ?? '',
  aiProvider: (process.env.AI_PROVIDER ?? '') as '' | 'anthropic' | 'openai',
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',
  anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
  openaiKey: process.env.OPENAI_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? '',
  addressApiUrl: process.env.ADDRESS_API_URL ?? '',
  addressApiToken: process.env.ADDRESS_API_TOKEN ?? '',
  marketDataKey: process.env.MARKET_DATA_API_KEY ?? '',
  emailKey: process.env.EMAIL_API_KEY ?? '',
};

export const supabaseConfigured = () => Boolean(env.supabaseUrl && env.supabaseAnon);

export type IntegrationState = 'active' | 'pending_config' | 'not_built';

export interface IntegrationStatus {
  key: string;
  state: IntegrationState;
  missing: string[];
  note: string;
}

// Status afledes af hvad der faktisk er konfigureret og hvad der faktisk er bygget i koden.
export function integrationStatuses(): IntegrationStatus[] {
  const miss = (pairs: [string, string][]) => pairs.filter(([, v]) => !v).map(([k]) => k);
  const aiKey = env.aiProvider === 'anthropic' ? env.anthropicKey : env.aiProvider === 'openai' ? env.openaiKey : '';
  const aiMissing = !env.aiProvider
    ? ['AI_PROVIDER']
    : miss([[env.aiProvider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY', aiKey]]).concat(
        env.aiProvider === 'openai' && !env.openaiModel ? ['OPENAI_MODEL'] : []
      );
  const stripeMissing = miss([['STRIPE_SECRET_KEY', env.stripeSecret], ['STRIPE_WEBHOOK_SECRET', env.stripeWebhook]]);
  const addrMissing = miss([['DATAFORDELER_API_KEY', process.env.DATAFORDELER_API_KEY ?? '']]);
  const mk = (key: string, missing: string[], note: string): IntegrationStatus => ({
    key, missing, note, state: missing.length ? 'pending_config' : 'active',
  });
  return [
    mk('stripe', stripeMissing, 'Kræver også et Stripe-produkt/pris pr. plan (stripe_price_id) og en webhook mod /api/stripe/webhook.'),
    mk('ai', aiMissing, 'Dokumentanalyse sker kun for dokumenter, brugeren har givet samtykke til.'),
    mk('address', addrMissing, 'Adressesøgning (DAR) og bygningsdata (BBR) via Datafordeler, gratis åbne data. Ejer- og vurderingsdata er beskyttede og ikke tilgængelige.'),
    { key: 'market_data', state: 'not_built', missing: ['Licens/aftale med dataleverandør', 'Adapter i src/lib/market'], note: 'Automatisk vurdering og markedsrapporter er forberedt i databasen, men har ingen datakilde.' },
    { key: 'bank', state: 'not_built', missing: ['Godkendt udbyder (fx PSD2-aggregator)', 'Juridisk afklaring'], note: 'Ikke bygget.' },
    { key: 'insurance', state: 'not_built', missing: ['Samarbejdsaftaler', 'Juridisk afklaring om forsikringsformidling'], note: 'Henvisningsflowet er bygget. Selve partnerintegrationen er ikke.' },
    mk('email', miss([['EMAIL_API_KEY', env.emailKey]]), 'Udsendelse af ugentlige rapporter og e-mailnotifikationer er ikke koblet til en udbyder.'),
    { key: 'microsoft365', state: 'not_built', missing: ['Azure-app', 'Behovsafklaring'], note: 'Ikke bygget.' },
    { key: 'accounting', state: 'not_built', missing: ['Dinero- eller andet regnskabs-API', 'Behovsafklaring'], note: 'Ikke bygget.' },
    { key: 'crm', state: 'not_built', missing: ['Valg af CRM'], note: 'Ikke bygget.' },
    { key: 'mitid', state: 'not_built', missing: ['Godkendt MitID-leverandør'], note: 'Ikke bygget. Login sker med e-mail og adgangskode.' },
  ];
}
