# Pushmeldingen fase 1: het contract tussen de drie sporen

- **Status:** 3 december 2026. Dit contract hoort bij `docs/thuisplanner-pushmeldingen-ontwerp.md` (§3–§7, §8 fase
  1). Bij twijfel gaat het ontwerp voor. Een wijziging aan dit contract gaat via de sessie die het schreef. Pas het
  daarna in alle drie de sporen aan.
- **Besluit:** Bas, 3 december 2026: *"Ja, start fase 1 met drie sporen"*.
- **Alleen lokaal.** Geen staging, geen bèta, geen migratie online, geen geheim, geen Pages-variabele. Pushen naar de
  eigen branch en een Draft PR mogen (staande toestemming A). Het migratienummer vraag je bij de PR aan de regie.

> **Release M1 (31 december 2026).** §2, §3 en §5 zijn bijgewerkt voor het nieuwe instellingenmodel van migratie
> `20261221120000`. Waar het ontwerp (§3.3, `alleen_accounts` in §6 en §8) iets anders zegt, geldt dit contract.

## 1. Wie raakt welke bestanden

| Spoor | Mag wijzigen | Leest alleen |
| --- | --- | --- |
| **1a Database** | `thuisplanner/supabase/migrations/<nummer>_meldingen.sql` (werknaam `29991231120000_meldingen.sql` tot de regie een nummer geeft), `thuisplanner/supabase/tests/**` (RLS-tests, tegenproeven, `statisch.js`, nacontrole), `verbinding.ps1`-lijsten, `avg-export.sql`, `dagoverzicht.sql`, het verwijderscript | de rest |
| **1b Functie** | `thuisplanner/supabase/functions/stuur-meldingen/**`, nieuwe bestanden in `thuisplanner/supabase/functions/_gedeeld/` (bestaande alleen uitbreiden, nooit gedrag wijzigen), `thuisplanner/supabase/tests/functies/stuur-meldingen*.test.mjs`, `functies.ps1`-lijst | `scripts/pushproef-stuur.mjs` en de WebCrypto-test als referentie |
| **1c App** | `thuisplanner/app/**` (behalve `scripts/pushproef-stuur.mjs` en de proefpagina: die blijven tot fase 5) | `supabase/` |

`config.toml` raakt alleen 1b (de sectie `[functions.stuur-meldingen]`). `lib/voorkeuren.ts` (`SLEUTELS`) is van 1c,
en `voorkeur_geldig` is van 1a. Het **contracttest-bestand** dat die twee vergelijkt, schrijft 1a. Het staat in
`supabase/tests` en leest `app/src/lib/voorkeuren.ts`.

## 2. Voorkeurssleutels (`account_preferences.prefs`)

Ontbreekt een sleutel, dan geldt de standaard (het profiel Gebalanceerd). De database (`private.voorkeur_geldig`,
`private.meldingen_standaard`) en de app (`SLEUTELS`, `MELDINGEN_STANDAARD`) houden dezelfde lijst;
`tests/voorkeuren-contract.js` bewaakt dat.

| Sleutel | JSON-waarde | Standaard |
| --- | --- | --- |
| `meldingen.aan`, `meldingen.stil` | `true` / `false` | `true` |
| `meldingen.kanaal.<onderdeel>` (`agenda`, `taken`, `boodschappen`, `verjaardagen`, `vakanties`, `spullen`, `gezin`) | `"push"`, `"app"`, `"overzicht"`, `"uit"` | agenda, taken, verjaardagen en gezin `push`; de rest `app` |
| `meldingen.gebeurtenis.agenda.<g>` (`herinnering`, `nieuw`, `gewijzigd`, `geannuleerd`) | `"volg"` of een kanaal | `volg`; `gewijzigd` `app` |
| `meldingen.gebeurtenis.taken.<g>` (`toegewezen`, `deadline`, `verlopen`, `afgerond`) | `"volg"` of een kanaal | `volg`; `afgerond` `app` |
| `meldingen.agenda.vooraf` | lijst van 1–5 verschillende uit `0, 5, 10, 15, 30, 60, 120, 1440` | `[30]` |
| `meldingen.agenda.heledag`, `.heledag.tijd` | `"uit"`, `"dag"`, `"avond"`; 06:00–11:00 of 18:00–22:00 | `dag`, `08:00` |
| `meldingen.taken.tijd` | `"HH:MM"` per kwartier | `08:00` |
| `meldingen.verjaardagen.vooraf`, `.tijd` | lijst uit `0, 1, 7`; tijd | `[0]`, `08:00` |
| `meldingen.vakanties.vooraf`, `.tijd` | lijst uit `1, 3, 7`; tijd | `[1]`, `19:00` |
| `meldingen.stil.van`, `.tot` | `"HH:MM"` per kwartier | `21:30`, `07:00` |
| `meldingen.pauze.van`, `.tot` | hele seconden sinds 1970; `0` = geen | `0` |
| `meldingen.inhoud` | `"kort"`, `"details"` | `kort` |

- `"volg"` betekent: het kanaal van het onderdeel. In M1 geeft alleen `push` een melding; `app` en `overzicht` worden
  bewaard, maar de app toont ze pas als ze iets doen (M2 en M4).
- De profielen (Rustig, Gebalanceerd, Alles volgen) staan niet in de opslag. Het zijn vaste waarden in
  `app/src/lib/meldingen/profielen.ts`; wijkt er iets af, dan heet het "Mijn voorkeuren".
- `reset_preferences('meldingen')` haalt alle sleutels met `meldingen.` weg.
- **Herhalende taken:** de planner leest taken alleen via `private.meldingen_open_taken`. Migratie `20261224120000`
  vervangt die functie door een versie per keer. Tot die online staat, mogen `VITE_MELDINGEN` en `VITE_HERHAALTAKEN`
  niet samen aan; de online build weigert dat (`scripts/staging-build.ts`).

## 3. RPC's voor de app (`public.*`, `authenticated`, via `private.require_uid()`)

Patroon zoals `set_preference`: de logica in `private.*` (security definer, vaste `search_path`), en een dunne
`public.*`-wrapper.

| RPC | Invoer | Uitvoer |
| --- | --- | --- |
| `register_push_device` | `p_endpoint text, p_p256dh text, p_auth text, p_label text, p_timezone text` | `table (id uuid, endpoint_hash text)` |
| `touch_push_device` | `p_endpoint_hash text, p_timezone text` | `boolean` (false = onbekend, opnieuw registreren) |
| `set_push_device_enabled` | `p_id uuid, p_enabled boolean` | `void` |
| `unregister_push_device` | `p_id uuid` | `void` (onbekend of van een ander: geen fout, niets gebeurt) |
| `my_push_devices` | `p_endpoint_hash text` (mag null) | `table (id uuid, label text, enabled boolean, last_ok_at timestamptz, is_dit_toestel boolean)` |
| `meldingen_beschikbaar` | – | `table (actief boolean, soorten text[])` (soorten uit `s1`…`s5`; leeg als het account niet is toegelaten: `alleen_accounts` noemt het niet en `iedereen` staat uit. Een lege lijst is niemand) |
| `set_preferences` | `p_waarden jsonb` (alleen geldige sleutels, alles of niets) | `table (prefs, version)` |
| `set_meldingen_pauze` | `p_uren integer` uit `0` (stoppen), `1`, `4`, `8`, `24` | `table (prefs, version)` |
| `stuur_proefmelding` | `p_endpoint_hash text` | `void` (hoogstens één per minuut per toestel, anders `P0001` met `TPM01`) |
| `set_item_reminder` | `p_item_soort text, p_item_id uuid, p_voorkomen date, p_stand text, p_minuten int, p_dag_offset smallint, p_tijd time` | `void` |
| `clear_item_reminder` | `p_item_soort text, p_item_id uuid, p_voorkomen date` | `void` |
| `my_item_reminders` | `p_item_soort text, p_item_id uuid` | `table (voorkomen date, stand text, minuten int, dag_offset smallint, tijd time)` |

- **`endpoint_hash`** = lowercase hex SHA-256 van de UTF-8-bytes van het endpoint. De app rekent die met
  `crypto.subtle`, de database met `encode(sha256(convert_to(endpoint,'UTF8')),'hex')`.
- **`p_label`:** `"iPhone"`, `"iPad"`, `"Android"` of `"Computer"`.
- **`p_timezone`:** een IANA-naam uit `pg_timezone_names`.

## 4. Werk-RPC's voor de functie (alleen `service_role`)

| RPC | Invoer | Uitvoer |
| --- | --- | --- |
| `meldingen_pak` | `p_token uuid, p_max integer` (≤ 200) | `table (id uuid, endpoint text, p256dh text, auth text, payload jsonb, ttl_s integer, urgentie text)`: alleen rijen die op dit moment opnieuw geautoriseerd zijn (ontwerp §6.5); `payload` hier pas opgebouwd |
| `meldingen_klaar` | `p_id uuid, p_token uuid, p_uitkomst text, p_code text` | `boolean` (idempotent per token) |
| `meldingen_los` | `p_token uuid, p_ids uuid[]` | `integer` (teruggegeven, telt niet als poging) |

**`p_uitkomst`:**

| Uitkomst | Betekenis | Gevolg |
| --- | --- | --- |
| `verzonden` | 201/202 | – |
| `verlopen` | 404/410 | het toestel wordt verwijderd |
| `geweigerd` | 400/403/413 | – |
| `opnieuw` | 429/5xx/netwerk | binnen de claimtermijn en `geldig_tot` |
| `onzeker` | het verzoek is mogelijk aangekomen, maar er kwam geen antwoord | – |

`p_code` is alleen een HTTP-status of een korte code, nooit tekst van de dienst.

## 5. De push-inhoud (`payload`, JSON, < 1 kB)

```json
{ "title": "Thuisplanner", "body": "Afspraak om 15:30", "url": "#/agenda/<uuid>/2026-12-17", "tag": "s1:<uuid>:2026-12-17", "ts": 1765981800000 }
```

- **`url`:**
  - `#/agenda/<id>/<YYYY-MM-DD>` (S1, S4);
  - `#/vandaag` (S2);
  - `#/taak/<id>` (S3, eigen moment van een taak);
  - `#/vakanties/<id>` (S5);
  - `#/instellingen/meldingen` (proefmelding).
- **`tag`:** `<soort>:<item-id>:<datum>`, met `:<vooraf>` erachter als er meer momenten mogelijk zijn; voor de bundels (S1-, S2- en S3-bundels) `<soort>:bundel-<household_id>:<datum>`, zodat wie in twee huishoudens zit, voor elk huishouden een eigen melding houdt.
- **`ts`:** het moment van het item in ms (voor `timestamp`).
- **Teksten:** exact volgens ontwerp §4.2. Bij `kort` nooit een titel of een naam.

## 6. Het aanroepen van de functie

- **Aanroep:** `POST <thuisplanner_wachtrij_url met de functienaam vervangen door stuur-meldingen>`, met de header
  `x-thuisplanner-wachtrij: <thuisplanner_wachtrij_geheim>` en de body `{}`. Zonder het juiste geheim: `401`.
- **Geheimen van de functie (alleen lokaal via `.env` van de stack, nooit gecommit):** `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Lokaal en in de tests gebruik je een **testpaar dat in de test zelf wordt
  gemaakt**, nooit het echte paar.
- **Toegelaten endpoints** (de functie controleert dat ook, naast `register_push_device`): `https://` met als host
  `*.push.apple.com`, `fcm.googleapis.com`, `updates.push.services.mozilla.com` of `*.notify.windows.com`. Een
  nep-pushdienst in de tests draait onder een testvlag die alleen lokaal aan kan (zoals `mail_testaanbieder`).

## 7. Service worker en app-routes (1c)

- **`sw.js`:** `renotify: false` en `timestamp: ts`; verder ongewijzigd.
- **Routes in `uitHash()`:**
  - `#/agenda/<id>/<datum>`, `#/taak/<id>` en `#/vakanties/<id>`;
  - `#/instellingen/meldingen[/afspraken|taken|jaarlijks|vakantie|rust|profiel|pauze|toestellen]`.
  
  Is het item er niet of niet zichtbaar, dan volgt één rustige regel, zonder te verraden of het privé was.
- **Schakelaar:** `VITE_MELDINGEN=aan` (zoals `VITE_VOORKEUREN`). Zonder de schakelaar is er geen rij "Meldingen" en
  geen regel "Herinnering".
- **Demo- en geheugenopslag:** 1c bootst de RPC's van §3 na, zodat de e2e zonder stack draait.

## 8. Foutcodes (zoals `lib/foutcodes.ts`)

| Code | Wanneer |
| --- | --- |
| `22023` | Onbekende sleutel, waarde, label, tijdzone of endpoint |
| `TPM01` | Proefmelding te vaak |
| `TPM02` | Te veel toestellen (komt niet voor: het oudste valt weg; gereserveerd) |
| `TPM03` | Te veel afwijkingen (> 200) |
| `42501` | Geen toegang (ook een item dat je niet mag zien: dezelfde fout als een onbekend id) |

## 9. Samenkomen (1d)

Elke sessie levert een Draft PR naar `thuisplanner-staging` op een eigen branch. De integratie (1d) brengt de drie
samen op de lokale stack, met de acceptatiecriteria van ontwerp §8 fase 1. De volgorde van mergen is altijd: eerst de
migratie online (een eigen akkoord, pas in fase 2), dan de rest.
