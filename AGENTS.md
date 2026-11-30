# Projectinstructies voor Codex

## Productkompas (verplicht)

Lees `PRODUCT_PRINCIPLES.md` vóór iedere product-, UX-, architectuur- of functionaliteitsbeslissing. Behandel dit document als de leidende productprincipes van Huisplan. Als een gevraagde implementatie hiermee lijkt te botsen, meld de botsing vóór implementatie en vraag om een beslissing. Herschrijf of wijzig `PRODUCT_PRINCIPLES.md` niet zonder expliciete opdracht.

Lees daarnaast ook `docs/productkompas-beslissingen.md` vóór iedere product-, UX-, architectuur- of functionaliteitsbeslissing. Daarin staan de genomen beslissingen over roadmap en bestaande functies, en de harde randvoorwaarden (gates) die daaruit volgen. Ook die beslissingen en randvoorwaarden zijn verplicht.

Lees ook `docs/roadmap.md` vóór iedere product-, UX-, architectuur- of functionaliteitsbeslissing. Daarin staan de volgorde, afhankelijkheden, status en gates van alle stappen, en de Productkompas-toets die vóór iedere nieuwe stap wordt ingevuld.

Verplichte leesvolgorde:

1. `PRODUCT_PRINCIPLES.md`
2. `docs/productkompas-beslissingen.md`
3. `docs/roadmap.md`
4. de relevante fase- of technische documentatie (bijvoorbeeld `docs/fase1-notities.md`, `docs/dataformaat-v1.md`, `supabase/README.md`)
5. pas dan de implementatie

Bij tegenstrijdigheid gaat een eerder document in deze volgorde voor op een later document. Meld de tegenstrijdigheid vóór implementatie.

## Review guidelines

Schrijf reviewopmerkingen in het Nederlands. Markeer als P1 (blokkerend):

**Privacy en afscherming**
- Elke nieuwe tabel of kolom met huishoudgegevens heeft RLS; een policy laat alleen actieve leden van hetzelfde
  huishouden toe. Privacy mag nooit alleen door de UI worden afgedwongen (beslissing 9).
- Privé-items blijven "Bezet" voor andere leden: geen titel, notitie of locatie in views, RPC's, Realtime-seintjes of
  pushmeldingen (besluiten 16 en 20). Seintjes bevatten alleen `{t, id, v, op}`.
- Geen persoonsgegevens, tokens of e-mailadressen in logs, foutmeldingen, URL's, lokale diagnostiek of analytics.
- Persoonlijke voorkeuren (`account_preferences`) raken andere leden nooit.

**Beveiliging**
- Nooit een service-role-key, databasewachtwoord of ander geheim in de frontend, in `VITE_`-variabelen, in de
  repository of in een workflow zonder GitHub-secret.
- Geen `sslmode=disable`, `rejectUnauthorized=false`, `NODE_TLS_REJECT_UNAUTHORIZED=0` of vergelijkbare omzeilingen.
- `SECURITY DEFINER`-functies: vaste `search_path`, rechtencontrole binnen de functie, `execute` alleen voor de
  bedoelde rol.
- De app weigert elke online Supabase-URL buiten de vastgelegde omgeving (staging, beta, productie).

**Migraties en uitrol**
- Migraties zijn uitbreidend: een oude app moet met de nieuwe database blijven werken. Geen `drop` of `rename` van
  kolommen die de huidige app nog gebruikt.
- Een PR met app-code die een nieuwe kolom, tabel of functie nodig heeft, vermeldt de bijbehorende migratie; die
  migratie moet online staan vóór de merge (incident 30 november 2026: een merge vóór de migratie maakte staging
  onbruikbaar).
- Een nieuw migratienummer volgt na de laatste migratie op de doeltak en komt nergens anders voor.

**Product**
- Bij een botsing met `PRODUCT_PRINCIPLES.md` of `docs/productkompas-beslissingen.md`: meld de botsing, met
  verwijzing.
- Teksten in de app zijn Nederlands, rustig en zonder vakjargon.

**Tests**
- Nieuwe logica heeft tests; een RLS-wijziging heeft een tegenproef (een lid van een ander huishouden ziet niets).

Zie ook `SECURITY.md`.
