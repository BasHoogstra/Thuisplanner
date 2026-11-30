# Beveiliging van Thuisplanner

## Een kwetsbaarheid melden

Meld een kwetsbaarheid privé via GitHub: tabblad **Security** → **Report a vulnerability**. Maak geen openbaar issue
aan en voeg geen echte persoonsgegevens toe aan je melding.

We bevestigen de ontvangst zo snel mogelijk en houden je op de hoogte van het herstel.

## Ondersteunde omgevingen

| Omgeving | Ondersteund |
| --- | --- |
| Besloten bèta (`app.mijnthuisplanner.nl`) | ja |
| Staging (testomgeving) | ja |
| Oudere builds en lokale demo's | nee |

## Wat er altijd geldt

- Huishoudgegevens zijn afgeschermd met Row Level Security in de database; alleen actieve leden van hetzelfde
  huishouden lezen ze. Privé-items tonen anderen alleen als "Bezet".
- Geen geheimen (service-role-keys, databasewachtwoorden, API-sleutels) in de frontend, de repository of logs.
- Versleutelde verbindingen worden nooit omzeild (geen `sslmode=disable`, `rejectUnauthorized=false` of
  `NODE_TLS_REJECT_UNAUTHORIZED=0`).
- Databasewijzigingen zijn uitbreidend en staan online vóór de app-code die ze nodig heeft.
- Wijzigingen aan online omgevingen, migraties en geheimen gebeuren alleen met een afzonderlijk akkoord van de
  eigenaar.

De reviewregels voor code staan in `AGENTS.md` (sectie "Review guidelines").
