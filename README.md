# AXIOM – Home Wealth Management

Next.js 15 + Supabase + Stripe. Kode du ejer.

## Opsætning
1. Opret et Supabase-projekt. Kør `supabase/migrations/001_init.sql`, `002_contact.sql`, `003_property_costs.sql`, `004_grants.sql` i rækkefølge (SQL editor).
2. Auth → URL-konfiguration: tilføj `NEXT_PUBLIC_SITE_URL` og `/auth/callback` som redirect.
3. Kopiér `.env.example` til `.env.local` og udfyld.
4. Stripe: opret produkt/pris, læg price-id på planen i adminpanelet (Planer). Webhook-endpoint: `/api/stripe/webhook` (events: checkout.session.completed, customer.subscription.*, invoice.*).
5. Opret dig som bruger, og sæt derefter din rolle til admin: `update profiles set role='admin' where id='<dit user id>';`
6. `npm install && npm run dev`. Drift: `npm run build && npm start` (fx Vercel).

## Principper
Ingen forretningsvilkår er hardcodet (pris, loyalitet, salgsvilkår styres i admin). Ingen fiktive tal. Integrationer vises kun aktive, når nøgler er sat. Se STATUS.md.
