// Register over partnertyper og hvordan de kan kobles på. Status afledes af data + miljøvariabler, aldrig af påstand.
export interface ConnectorType {
  category: string; label: string; route: string; legal: string; data: string[]; envHint: string;
}

export const CONNECTOR_TYPES: ConnectorType[] = [
  { category: 'bank', label: 'Banker', route: 'PSD2-aggregator (Tink, Enable Banking, Neonomics) eller direkte aftale', legal: 'Kræver AISP-registrering hos Finanstilsynet, eller brug af aggregatorens licens', data: ['Konti og saldi', 'Transaktioner', 'Lånetilbud (henvisning)'], envHint: 'PARTNER_<PRÆFIKS>_API_KEY' },
  { category: 'realkredit', label: 'Realkreditinstitutter', route: 'Direkte partneraftale + webhook, eller medlemmets eget samtykke via aggregator', legal: 'Samtykke fra medlem, databehandleraftale', data: ['Restgæld', 'Rente og løbetid', 'Omlægningstilbud (henvisning)'], envHint: 'PARTNER_<PRÆFIKS>_API_KEY' },
  { category: 'forsikring', label: 'Forsikringsselskaber', route: 'Henvisning via webhook, senere policedata via aftale', legal: 'Forsikringsformidling kræver registrering; ren henvisning har lettere krav', data: ['Policer', 'Præmie og selvrisiko', 'Tilbud (henvisning)'], envHint: 'PARTNER_<PRÆFIKS>_API_KEY' },
  { category: 'pension', label: 'Pensionsselskaber', route: 'Pensionsinfo.dk eller direkte aftale', legal: 'Samtykke fra medlem, databehandleraftale', data: ['Opsparing', 'Forventet udbetaling'], envHint: 'PARTNER_<PRÆFIKS>_API_KEY' },
  { category: 'maegler', label: 'Ejendomsmæglere', route: 'Henvisning via webhook eller datapakke-link (allerede bygget)', legal: 'Mæglerloven. Partnermægler står for salget', data: ['Boligdata', 'Dokumenter', 'Vurderingsanmodning'], envHint: 'PARTNER_<PRÆFIKS>_API_KEY' },
];

export interface PartnerLike { id: string; name: string; category: string; integration_mode: string | null; webhook_url: string | null; env_prefix: string | null }

export const prefixOk = (p: string | null | undefined) => !!p && /^[A-Z][A-Z0-9_]{1,40}$/.test(p);
export const keyName = (p: string) => `PARTNER_${p}_API_KEY`;
export const secretName = (p: string) => `PARTNER_${p}_WEBHOOK_SECRET`;

export type PartnerLinkState = 'manual' | 'pending_config' | 'active';

// 'active' kun hvis tilstanden er webhook, URL er sat, prefix er gyldigt og begge hemmeligheder faktisk findes i miljøet.
export function partnerLink(p: PartnerLike): { state: PartnerLinkState; missing: string[] } {
  if (p.integration_mode !== 'webhook') return { state: 'manual', missing: [] };
  const missing: string[] = [];
  if (!p.webhook_url) missing.push('Webhook-URL på partneren');
  if (!prefixOk(p.env_prefix)) { missing.push('Miljø-præfiks (fx SPAREKASSEN)'); return { state: 'pending_config', missing }; }
  if (!process.env[keyName(p.env_prefix!)]) missing.push(keyName(p.env_prefix!));
  if (!process.env[secretName(p.env_prefix!)]) missing.push(secretName(p.env_prefix!));
  return { state: missing.length ? 'pending_config' : 'active', missing };
}
