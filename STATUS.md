# Status

## Bygget
Offentlig side, tilmelding + 6-trins onboarding, Stripe-checkout + webhook, medlemsdashboard (Min bolig, boligformue, økonomi), AXIOM AI (chat + dokumentanalyse med samtykke), Boligmarkedet, Finansiering, Forsikring, Living, Medlemsfordele, Marketplace/henvisninger med samtykke, Sælg min bolig, Dokumentcenter, Notifikationer, Indstillinger (eksport/sletning), adminpanel (medlemmer, økonomi, mægler, partnere, indhold, planer, loyalitet, integrationer, logs), 26 entiteter med RLS.

## Verificeret
Typecheck og produktionsbuild består; forside set i desktop og mobil. IKKE testet mod ægte Supabase, Stripe eller AI-udbyder.

## Mangler / kræver eksterne ting
E-mail/push-udsendelse, bank- og forsikringspartner-API'er, markedsdata og automatisk vurdering, MitID, M365/regnskab/CRM, AI-billedanalyse i Living. Adresseopslag (DAR) og bygningsdata (BBR) kører via Datafordeler med DATAFORDELER_API_KEY. Ejer- (EJF) og vurderingsdata (SVR) er beskyttede og kræver et virksomheds-IT-system og godkendelse.

## Juridisk
Alle juridiske sider er udkast. Salærfrit salg må ikke garanteres før vilkår er godkendt. Sletning af konto kan ikke automatisk opsige Stripe-abonnement; bogføringsdata skal opbevares.
