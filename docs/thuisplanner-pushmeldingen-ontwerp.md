# Thuisplanner: definitieve pushmeldingen (ontwerp, bouwplan en acceptatiecriteria)

- **Status:** ontwerp, 2 december 2026. Gemerged in PR #87. De Codex-review van PR #87 (1 × P1, 5 × P2) is
  verwerkt: rechten opnieuw bij `meldingen_pak` (§3.7, §6.5, tegenproef 13), de ontvangers bij een afspraak met
  alleen een kind (§3.5), een zoekvenster per soort (§6.2), de TTL naar de resterende geldigheid (§3.8), alleen een
  echte toewijzingswijziging (§3.6) en een meting van de aankomst op het toestel (§8, fase 2). De nacontrole van
  Codex op PR #90 (1 × P2, herinnering bij 0 minuten vooraf) is verwerkt in §6.2.
- **Besloten (3 december 2026, Bas via het regiebord):** planning A en de keuzes B2–B6 zoals geadviseerd (§10).
  Alleen documentatie: er is niets gebouwd. Er zijn geen
  migraties, Supabase-geheimen, Pages-variabelen of uitrol gedaan. Elke stap daarvan vraagt een eigen akkoord van Bas
  (§9).
- **Opdracht:** werkpakket "definitieve pushmeldingen" van Bas (2 december 2026). Voorlopig alleen onderzoek, ontwerp en
  voorbereiding. De gezinsbèta van 14 december komt niet in gevaar.
- **Gelezen, in de verplichte volgorde:**
  - `PRODUCT_PRINCIPLES.md`;
  - `docs/productkompas-beslissingen.md`: besluiten 4, 12, 14, 16 en 20, en de gates "Herinneringen" en "Persoonlijke
    instellingen";
  - `docs/roadmap.md`: besloten bèta, V1–V11, agendakoppelingen en hybride app;
  - `docs/thuisplanner-meldingen.md` (M1–M8);
  - `docs/thuisplanner-personalisatie-beta-plan.md` (technisch ontwerp §2);
  - `docs/thuisplanner-bijlage-personalisatie-meldingen.md`;
  - `docs/thuisplanner-p1-vervolg-voorstel.md`;
  - `docs/thuisplanner-pushproef-checklist.md`.
- **Codebasis gelezen:** `origin/thuisplanner-staging` (`0b30aac`, migraties tot en met `20261201120000`).
- **Verhouding tot eerdere stukken:**
  - Dit document **vervangt** het technisch ontwerp van de meldingen in `thuisplanner-personalisatie-beta-plan.md` §2.
  - Het vervangt ook de meldingenregels in de bijlage (§1.2 regel 13 en §3).
  - Waar het afwijkt, staat dat in §1.
  - Planning en migratienummers blijven bij de roadmap en de regie.

Leeswijzer:
- §0 samenvatting;
- §1 eerst gemeld (afwijkingen en botsingen);
- §2 wat er al is;
- §3 architectuur;
- §4 de vijf soorten meldingen;
- §5 schermontwerp;
- §6 betrouwbaarheid en randgevallen;
- §7 privacy en beveiliging;
- §8 bouwplan met acceptatiecriteria;
- §9 akkoorden;
- §10 beslispunten;
- §11 Productkompas-toets.

---

## 0. Samenvatting

- **Wat:** echte pushmeldingen voor vijf soorten:
  - agenda-afspraken;
  - openstaande taken;
  - nieuw aan jou gegeven taken;
  - verjaardagen en belangrijke dagen;
  - vakanties.
- **Instellingen:** de instellingen staan onder *Meer → Persoonlijke instellingen → Meldingen*. Ze zijn persoonlijk
  per account, met een herinneringsmoment per soort. Per afspraak of taak kun je afwijken; dat geldt alleen voor jou.
- **Toestellen:** elk toestel registreert zichzelf zodra je op dat toestel meldingen aanzet. Er zijn geen bestanden
  en geen PowerShell meer nodig.
- **Hoe:** volledig binnen Supabase, de laptop speelt geen rol.
  1. pg_cron draait elke minuut een SQL-ronde.
  2. Die ronde bepaalt uit de **actuele** gegevens wat er af moet.
  3. Ze claimt elke melding precies één keer en bouwt de tekst op volgens de privacyregels.
  4. Alleen als er werk is, roept ze via pg_net de Edge Function `stuur-meldingen` aan.
  5. Die functie versleutelt (RFC 8291) en ondertekent (VAPID, RFC 8292) met WebCrypto.
  6. Daarna stuurt de functie naar de pushdienst van Apple, Google of Mozilla.
  
  Dit is hetzelfde patroon als de uitnodigingsmail (`uitnodigingsmail_ronde`, Vault, wachtrijgeheim). Er komt geen
  nieuwe dienst of nieuw pakket bij.
- **Kosten:** €0 extra. Pushdiensten zijn gratis, en pg_cron, pg_net en Edge Functions zitten in Free en Pro. Er komt
  geen nieuw abonnement.
- **Privacy:**
  - Een melding toont standaard **geen titels of namen**, alleen soort en tijd. Details zijn een eigen, expliciete
    keuze (§4.7).
  - Een privé-afspraak van een ander geeft nooit een melding.
  - Notities, plek, voorbereiding en huishoudkennis staan nooit in een melding.
  - De server toetst de rechten op het moment van verzenden.
- **Planning (advies, §10 B1):**
  - Vóór 14 december alleen lokaal bouwen. Staging en de bèta-omgeving worden daarbij niet aangeraakt.
  - Daarna intern op staging bij Bas en Sanne, vanaf ±17 december en door de kerst heen.
  - De gezinnen krijgen meldingen op **maandag 11 januari 2027**.
  - Afwijken per afspraak of taak volgt een week later.

---

## 1. Eerst gemeld: afwijkingen van eerdere stukken en botsingen

| # | Wat | Eerder | Nu (voorstel) | Waarom |
| --- | --- | --- | --- | --- |
| **A1** | **Planning B1 op 14 december** | Bijlage §3/§5 en roadmap ("B1 14 december"): migratie op staging 8 december, gezinnen 14 december | **Niet haalbaar zonder de bèta te raken.** Op 2 december is van B1 nog niets gebouwd: geen tabel, functie of scherm. De bèta-gates V1–V11 en hun migratie (P2) hebben voorrang, net als de 8-dagenproef. Advies: bouwen vóór 14 december, intern vanaf ±17 december, gezinnen 11 januari | De opdracht: "breng de gezinsbèta niet in gevaar". Een tweede migratie in de wachtrij vlak vóór de start is precies het risico van het incident van 30 november |
| **A2** | **Vergrendelscherm standaard** | Voorstel besluit 20 / beta-plan D5: standaard "tijd en titel" | Standaard **zonder details** ("Afspraak om 15:30"). Titels en namen alleen na een **expliciete keuze**, gevraagd in de aanzet-stap (§5.3) | Technische voorwaarde van Bas: "geen gevoelige gegevens op het vergrendelscherm zonder expliciete voorkeur". Een gedeelde titel als "Huisarts Loïs" is ook gevoelig |
| **A3** | **Verjaardagen en belangrijke dagen** | K6: geen eigen soort, ze lopen mee met de hele-dagafspraken | **Eigen soort**, zonder migratie in `events`. Een *jaarlijks terugkerende hele-dagafspraak* (`recurrence_freq = 'yearly'`, `start_time is null`) is een "jaarlijkse dag". De + maakt verjaardagen al zo (`zin.ts`, "jarig") | Bas vraagt deze soort expliciet. De regel is eenduidig en vraagt geen nieuw veld. Zo'n afspraak geeft dan geen tweede herinnering als hele-dagafspraak (§6.4) |
| **A4** | **Per afspraak of taak afwijken** | Beta-plan: `event_reminders` in B3; bijlage: `item_reminders` in het takenpakket TK (met `due_time`) | `item_reminders` komt in **de eerste meldingenmigratie**, los van `due_time`. Een taak zonder tijd krijgt een persoonlijke herinnering op een gekozen dag en tijd. TK gebruikt later dezelfde tabel | Bas vraagt afwijken per item als kernfunctie. Dit voorkomt een tweede gate-9-ronde, en het takendomein hoeft niet eerst te wijzigen |
| **A5** | **Vakantieherinneringen** | N10: standaard uit, fase B2 | **Standaard aan**, fase 1. Eén melding de avond vóór vertrek (19:00), alleen als de vakantie een vertrekdatum heeft | Het komt een paar keer per jaar voor en vergeten heeft dan veel gevolg. Dat past bij principe 6. Bas noemt de soort expliciet |
| **A6** | **Activiteit en samenvattingen** (N5–N9, N11, N12) | Fase B2 | **Buiten dit pakket.** Alleen de vijf soorten van Bas. De outbox is zo gebouwd dat B2 later alleen triggers toevoegt | Principe 2 en 6: eerst bewijzen dat deze vijf rust geven |
| **A7** | **Stille uren en afspraakherinneringen** | M6-uitzondering als aparte schakelaar (B3) | Geen aparte schakelaar. Een herinnering voor een afspraak die **zelf** in je stille uren valt, komt toch. Al het andere schuift naar het einde van de stille uren (§6.3) | Eén instelling minder. Wie om 23:00 een vlucht heeft, wil die herinnering. Per item kun je hem uitzetten |
| **A8** | **Cloudflare Access op staging** (K8) | – | Ongewijzigd risico, alleen voor de interne test. De bèta draait zonder Access (V7). Tikken op een melding kan op staging eerst de Access-inlog tonen | Geen actie in dit pakket. De Access-sessie staat op het maximum (V11-overbrugging) |

Er is **geen botsing met het Productkompas** zelf. A1, A2 en A4 wijken af van voorstellen die nog niet waren
goedgekeurd (besluit 20, "Voorstel, ter beslissing"). Ze liggen daarom als beslispunt voor (§10).

---

## 2. Inventaris: wat er al is

| Onderdeel | Stand (`thuisplanner-staging`) | Gebruik in dit ontwerp |
| --- | --- | --- |
| Service worker `app/public/sw.js` | Alleen `push` en `notificationclick`. Toont `{title, body, url, tag}`, opent een adres binnen de app met `?van=melding`. Geen cache | Blijft. Erbij komen `renotify: false`, `timestamp` en `pushsubscriptionchange` (§6.6) |
| `app/src/pwa/` | Proefpagina achter `VITE_PUSHPROEF=1`; `push.ts` (stand, VAPID-sleutelcontrole, abonnement als tekst) | `pushStand()` en `publiekeVapidSleutel()` hergebruiken; de proefpagina en het kopiëren vervallen (fase 5) |
| `scripts/pushproef-stuur.mjs` | aes128gcm + VAPID met `node:crypto`; de test ontsleutelt met WebCrypto | Referentie voor de Deno-versie in de Edge Function |
| VAPID-paar | Definitief voor staging en bèta. De publieke sleutel staat in `VITE_VAPID_PUBLIC_KEY`, de privésleutel alleen lokaal bij Bas en in de kluis | Wordt een Supabase-geheim van `stuur-meldingen` (eigen akkoord, per omgeving) |
| Pushproef (2 december) | iPhone Bas: aangekomen met de app open, op de achtergrond, dicht, vergrendeld en na herstart (±1 min). Tikken opende `#/agenda` | Gate "pushproef" (besluit 16) deels gehaald. De 24-uurstest en het toestel van Sanne lopen nog in P0 |
| `account_preferences` + `voorkeur_geldig` + `set_preference` / `reset_preferences` | Op staging (migratie 25). Sleutels per account, vaste waarden, alleen de eigen rij | Nieuwe sleutels `meldingen.*` (§3.3). `reset_preferences('meldingen')` was al aangekondigd |
| pg_cron, pg_net, Vault | In gebruik: `uitnodigingsmail_ronde` (elke minuut), opruimtaken. Geheimen `thuisplanner_wachtrij_url` en `_geheim` in Vault | Zelfde patroon. Het adres van de functie volgt uit de bestaande URL (zoals `documenten_opruimen_ronde`) |
| Claim met token en termijn | `_gedeeld/verzendronde.ts` + `uitnodigingsmail_pak/klaar/los` | Zelfde regels: claimen, teruggeven en een onzekere uitkomst (§6.1) |
| Afspraken | `events` (datum, tijd of hele dag, `recurrence_freq` dagelijks/wekelijks/maandelijks/jaarlijks, `recurrence_until`), `event_exceptions`, losgemaakte keren (`series_id`, `original_date`), `deleted_at`, `visibility` household/private, `event_participants` (leeg = hele huishouden), `event_details` met titel. `households.timezone` | Bron voor afspraken en jaarlijkse dagen, via één tussenfunctie `private.voorkomens_in_venster` (§3.5) |
| Taken | `tasks.due_date` (geen tijd), `assignee_member_id`, `done_on`, `deleted_at`, `trip_id`/`trip_visibility`, `plan_id` | Openstaande taken (bundel) en "aan jou gegeven" (trigger) |
| Vakanties | `trips.start_date`, `name` (gedeeld, geen privé-vakanties), voorbereidingen = taken met `trip_id` | Vakantieherinnering met het aantal open voorbereidingen |
| Leden | `household_members.kind` (adult/child), `user_id`, `status`; kinderen hebben geen account | Ontvangers zijn alleen actieve volwassen leden met een account |
| Instellingenscherm | `Instellingen.tsx`: hub plus `#/instellingen/<deel>` (startscherm, overzicht, agenda) | Nieuw deel `meldingen` met subpagina's (§5) |
| Functieschakelaars per account (F0) | Niet gebouwd | Niet nodig. "Eerst intern" loopt via een lijst accounts in `meldingen_config` (§3.7) |

---

## 3. Architectuur

### 3.1 Overzicht

```
 Toestel (PWA)                       Supabase (staging / bèta)                          Pushdienst
 ─────────────                       ─────────────────────────                          ──────────
 Meldingen aanzetten ── RPC ──────▶ push_devices (abonnement, tijdzone)
 Instellingen        ── RPC ──────▶ account_preferences (meldingen.*)
 "Herinnering" bij item ─ RPC ────▶ item_reminders (alleen eigen rij)
                                     tasks ──trigger──▶ notification_outbox (alleen id's)

                                     pg_cron, elke minuut
                                       └▶ private.meldingen_ronde()
                                            1. plannen: wat valt in (nu − 10 min, nu + 1 min]?   (uit actuele gegevens)
                                            2. filteren: account actief lid, mag het item zien, soort aan,
                                               toestel aan, stille uren, item-afwijking
                                            3. claimen in notification_log (unieke sleutel → nooit dubbel)
                                            4. tekst opbouwen volgens meldingen.inhoud (nooit notities/plek)
                                            5. alleen bij werk: pg_net → Edge Function stuur-meldingen
                                                                        │  pak(token) → versleutel + VAPID
                                                                        └──────── HTTPS ─────────────▶ Apple / Google /
 sw.js toont de melding ◀───────────────────────────────────────────────────────────────────────────── Mozilla push
 tik → #/agenda/<id>/<datum> of #/taak/<id> (?van=melding)
```

**Waarom zo:**
- **Alles uit actuele gegevens, elke minuut.** Er wordt niets vooruit ingepland dat kan verouderen. Een gewijzigde,
  verplaatste of verwijderde afspraak heeft daardoor vanzelf de juiste (of geen) herinnering. Dat geldt ook voor een
  losgemaakte of overgeslagen keer.
- **Privacy en tekst in SQL, versleuteling in de functie.** De rechtenlogica staat naast de RLS en wordt met dezelfde
  SQL-tests (gate 9) bewezen. De Edge Function ziet alleen kant-en-klare tekst en het abonnement. Ze beslist niets
  over wie wat mag zien.
- **Supabase in plaats van Cloudflare.** Een Cloudflare Worker met cron zou een databasegeheim in Cloudflare vragen:
  een geheim meer op een tweede plek. Versturen vanuit Postgres zelf kan niet: pgcrypto kent geen ECDH en geen
  AES-GCM.

### 3.2 Toestellen: `push_devices` (nieuw)

| Kolom | Toelichting |
| --- | --- |
| `id uuid pk` | – |
| `user_id uuid not null → auth.users on delete cascade` | Het account, niet het lid |
| `kanaal text not null default 'webpush'` (`webpush`, later `apns`, `fcm`) | Roadmap A-D7: de hybride app kan later APNs gebruiken zonder herbouw |
| `endpoint text not null unique`, `p256dh text`, `auth text` | Het abonnement. **Nooit leesbaar voor de app**: alleen de functie leest het, via een `private`-RPC met de service-rol |
| `endpoint_hash text not null` | SHA-256 van het endpoint. Zo herkent de app "dit toestel" zonder het endpoint terug te lezen |
| `label text` | Uit een vaste lijst (`iPhone`, `iPad`, `Android`, `Computer`), in de app afgeleid. Geen vrije tekst, geen modelnaam |
| `timezone text not null` | Gecontroleerd tegen `pg_timezone_names` (zoals `households.timezone`), bijgewerkt bij elke start |
| `enabled boolean not null default true` | "Meldingen op dit toestel" |
| `created_at`, `last_seen_at`, `last_ok_at`, `failures smallint` | Opruimen en foutafhandeling (§6.6) |

**RPC's** (security definer, via de bestaande toegangspoort `private.require_uid()`):

| RPC | Wat |
| --- | --- |
| `register_push_device(endpoint, p256dh, auth, label, timezone)` | Upsert op endpoint. Hing het endpoint aan een ander account, dan wordt het overgezet: dat toestel is van account gewisseld, en het oude account krijgt er niets meer op. Controleert de vorm: alleen `https://`, alleen bekende pushdiensten (§7.3), een lengtegrens. Hoogstens 10 toestellen per account; daarboven valt het oudste weg |
| `touch_push_device(endpoint_hash, timezone)` | Bij elke start: `last_seen_at` en de tijdzone bijwerken |
| `set_push_device_enabled(id, enabled)` | Alleen een eigen toestel |
| `unregister_push_device(id)` | Eigen toestel verwijderen, ook bij uitloggen |
| `my_push_devices(endpoint_hash)` | Alleen `id`, `label`, `enabled`, `last_ok_at`, `is_dit_toestel`. Nooit het endpoint of de sleutels |

### 3.3 Voorkeuren: nieuwe sleutels in `account_preferences`

Er komt geen nieuwe tabel bij. `private.voorkeur_geldig` wordt uitgebreid; de bestaande check blijft staan.
**Ontbreekt een sleutel, dan geldt de standaard**, zodat er geen backfill nodig is. De waarden komen uit vaste lijsten,
nooit uit vrije tekst. Eén contracttest houdt `lib/voorkeuren.ts` en de database gelijk.

| Sleutel | Waarden | Standaard |
| --- | --- | --- |
| `meldingen.aan` | boolean (hoofdschakelaar account: "alles even uit") | `true` (alleen werkzaam op een toestel met toestemming) |
| `meldingen.afspraken` | boolean | `true` |
| `meldingen.afspraken.vooraf` | minuten: `0, 5, 10, 15, 30, 60, 120, 1440` | `30` |
| `meldingen.afspraken.heledag` | `"uit"`, `"dag"` (op de dag), `"avond"` (de avond ervoor) | `"dag"` |
| `meldingen.afspraken.heledag.tijd` | `"HH:MM"` per kwartier; dag 06:00–11:00, avond 18:00–22:00 | `"08:00"` (dag) / `"19:00"` (avond) |
| `meldingen.taken` | boolean (bundel openstaande taken) | `true` |
| `meldingen.taken.tijd` | `"HH:MM"` per kwartier, 06:00–21:00 | `"08:00"` |
| `meldingen.toegewezen` | boolean | `true` |
| `meldingen.jaarlijks` | boolean | `true` |
| `meldingen.jaarlijks.vooraf` | dagen: `0, 1, 7` | `0` |
| `meldingen.jaarlijks.tijd` | `"HH:MM"` per kwartier, 06:00–21:00 | `"08:00"` |
| `meldingen.vakantie` | boolean | `true` |
| `meldingen.vakantie.vooraf` | dagen: `1, 3, 7` | `1` |
| `meldingen.vakantie.tijd` | `"HH:MM"` per kwartier, 06:00–21:00 | `"19:00"` |
| `meldingen.stil` | boolean | `true` |
| `meldingen.stil.van`, `meldingen.stil.tot` | `"HH:MM"` per kwartier | `"22:00"`, `"07:00"` |
| `meldingen.inhoud` | `"kort"` (zonder titels en namen), `"details"` | `"kort"` (§4.7) |

`reset_preferences('meldingen')` haalt alle `meldingen.*` weg. `'weergave'` laat ze staan.

### 3.4 Afwijken per item: `item_reminders` (nieuw)

| Kolom | Toelichting |
| --- | --- |
| `user_id` (cascade), `household_id`, `item_soort` (`event`, `task`), `item_id` | Van wie en waarvoor. Foreign key met cascade op het item |
| `voorkomen date` (null = alle keren) | Bij een reeks: "alleen deze keer" of "elke keer" |
| `stand text` (`uit`, `vooraf`, `moment`) | Geen herinnering, minuten vooraf, of een eigen moment |
| `minuten int` (zelfde lijst als §3.3) | Bij `vooraf` (alleen afspraken met tijd) |
| `dag_offset smallint` (−7…0), `tijd time` (per kwartier) | Bij `moment`: bijvoorbeeld "de dag ervoor om 19:00" (afspraken, taken met datum), of "op de datum om 09:00" |
| uniek (`user_id`, `item_soort`, `item_id`, `coalesce(voorkomen, '-infinity')`) | Eén afwijking per persoon per item (per keer) |

- **RLS:** alleen de eigen rij, ook niet voor de eigenaar van het huishouden (gate "Persoonlijke instellingen").
  Schrijven alleen via `set_item_reminder` / `clear_item_reminder`, die controleren dat het account het item **nu mag
  zien**. Een privé-afspraak van een ander geeft dezelfde fout als een onbekend id.
- **Wat het niet doet:** het verandert niets aan het item en niets voor anderen. De seintjes (`{t, id, v, op}`)
  blijven ongewijzigd: de tabel heeft geen realtime. De app haalt de eigen afwijkingen op bij het openen van een item.
- **Bij een taak zonder datum:** alleen `moment` met een absolute datum, opgeslagen als `voorkomen` plus `tijd` en
  `dag_offset = 0`. Zo kan een taak zonder datum toch een persoonlijke herinnering krijgen ("herinner mij vrijdag om
  9:00").
- Het takenpakket TK (taak met tijd) gebruikt later dezelfde tabel (bijlage B-T2).

### 3.5 Plannen: `private.meldingen_te_versturen(p_nu)`

Eén SQL-functie geeft per minuut de **kandidaten**: `(user_id, soort, item_id, voorkomen, fire_at, variant)`.

| Soort | Bron | `fire_at` |
| --- | --- | --- |
| Afspraak met tijd | `private.voorkomens_in_venster(huishouden, van, tot)`: reeksen via `occurs_on`, min `event_exceptions`, plus losgemaakte keren. `deleted_at is null` | (`datum` + `start_time`) in `households.timezone` − afwijking of `afspraken.vooraf` |
| Afspraak hele dag (niet jaarlijks) | idem | `datum` (− 1 dag bij "avond") + `heledag.tijd` |
| Jaarlijkse dag | idem, `recurrence_freq = 'yearly'` en `start_time is null` (ook een losgemaakte keer van zo'n reeks) | `datum` − `jaarlijks.vooraf` + `jaarlijks.tijd` |
| Openstaande taken (bundel) | `tasks`: verantwoordelijke is mijn lid, `done_on is null`, `deleted_at is null`, `due_date <= vandaag`. Taken met afwijking `uit` vallen weg | vandaag + `taken.tijd`, alleen als er ≥ 1 taak is |
| Taak met eigen moment | `item_reminders` (`moment`) | het gekozen moment |
| Aan jou gegeven | `notification_outbox` (§3.6), na 2 minuten bundeltijd | aangemaakt + 2 min |
| Vakantie | `trips.start_date = vandaag + vakantie.vooraf`, `deleted_at is null` | `start_date` − `vooraf` + `vakantie.tijd` |

- **Tijdzone:**
  - Afspraken en dagmomenten rekenen in `households.timezone`. Een afspraak van 15:00 is 15:00 thuis, ook als je
    toestel tijdelijk in een andere zone staat.
  - De omzetting gebeurt per voorkomen, met `make_timestamptz(..., tz)`. Zo kloppen zomer- en wintertijd per datum.
  - Een lokale tijd die niet bestaat (02:30 op de nacht van de zomertijd) schuift naar het eerstvolgende bestaande
    moment. Een tijd die twee keer bestaat (02:30 in oktober), gaat één keer af. Beide zijn getest met een vaste klok
    (§8, fase 1).
- **Stille uren** rekenen in de tijdzone **van het toestel** (§6.3). Wie op vakantie in een andere zone zit, wordt niet
  om 02:00 lokale tijd gewekt.
- **De tussenfunctie `voorkomens_in_venster`** is de enige aansluiting op de herhaling. Agenda fase A (rijkere
  herhaling, tijdzone per afspraak, meerdaags) vervangt alleen die functie, en de herinneringstests draaien in de
  regressieset van fase A mee.
- **Ontvangers van een afspraak:**
  - de accounts van de deelnemers (`event_participants` → `household_members.user_id`, actief, volwassen);
  - zonder deelnemers, of als **geen enkele deelnemer een account heeft** (bijvoorbeeld alleen een kind): alle
    actieve volwassen accounts van het huishouden. Zo krijgen ouders de zwemles van hun kind;
  - met minstens één deelnemer met een account: alleen de deelnemers met een account. Een kind zonder account maakt
    de kring dan niet groter;
  - een **privé-afspraak**: alleen de eigenaar (`owner_user_id`), nooit een ander.
- **Ontvangers van een vakantie:** alle actieve volwassen accounts. Vakanties hebben geen deelnemerslijst.
- **Meerdaagse afspraak:** alleen een herinnering bij de start, niet elke dag.

### 3.6 Aan jou gegeven: `notification_outbox` (nieuw)

- Een trigger `after insert or update of assignee_member_id on tasks` schrijft
  `(household_id, soort 'toegewezen', task_id, assignee_member_id, actor_user_id = auth.uid(), aangemaakt)`.
- De trigger schrijft **geen titel en geen inhoud**.
- Bij een update alleen als de verantwoordelijke **echt verandert**:
  `OLD.assignee_member_id IS DISTINCT FROM NEW.assignee_member_id`. De app stuurt het veld bij elke bewerking mee
  (`naarTaakVelden` in `lib/lokaal/omzetten.ts`), en `UPDATE OF` vuurt ook bij een ongewijzigde waarde.
- Er is geen rij als:
  - de nieuwe verantwoordelijke geen account heeft (een kind);
  - de actor dezelfde is als de verantwoordelijke ("nooit over een eigen actie");
  - de taak al af is.
- Bij verzenden opnieuw gecontroleerd: staat de taak nog op jouw naam, is ze nog open en niet verwijderd? Anders
  vervalt de melding stil.
- **Bundelen:** meerdere toewijzingen aan dezelfde persoon binnen 2 minuten worden één melding ("Er zijn 3 taken voor
  je").
- Een oude app schrijft taken zoals altijd, en de trigger werkt ook dan. De outbox is uitbreidbaar voor B2 (andere
  soorten) zonder tabelwijziging.
- Opruimen: verwerkte rijen na 2 dagen.

### 3.7 Claimen en verzendlog: `notification_log` (nieuw), configuratie: `meldingen_config` (nieuw)

**`notification_log`**, één rij per melding per toestel:

| Kolom | Toelichting |
| --- | --- |
| `id`, `user_id`, `device_id` | – |
| `soort`, `item_id` (null bij bundels), `voorkomen date`, `variant text` | Wat. `variant` = het moment van het item op het moment van plannen (bijvoorbeeld `2026-12-17T15:00`) |
| `fire_at`, `status` (`geclaimd`, `verzonden`, `gemist`, `mislukt`, `overgeslagen`), `pogingen`, `claim_token`, `claim_tot`, `fout` (alleen een code) | Afhandeling, zelfde regels als de uitnodigingsmail |
| `payload jsonb` | `{title, body, url, tag}`, opgebouwd in SQL **in `meldingen_pak`, op het moment van uitgeven aan de functie**, na een nieuwe rechtencontrole (§6.5). Bij een herhaling wordt de tekst opnieuw gecontroleerd en opgebouwd. Wordt **leeggemaakt zodra de status definitief is** (§7.2) |
| `geldig_tot timestamptz` | Het laatste moment waarop de melding nog zin heeft (§6.2). Bepaalt de `TTL` |
| **uniek** (`device_id`, `soort`, `coalesce(item_id, nil)`, `voorkomen`, `variant`) | De idempotentiesleutel |

- Bewaartermijn 14 dagen (pg_cron, dagelijks), alleen tellingen blijven. De app kan het log niet lezen.
- **`private.meldingen_config`:** één rij met:
  - `actief boolean`: de noodschakelaar;
  - `soorten_aan text[]`: per soort aan of uit, zonder nieuwe build;
  - `alleen_accounts uuid[]`: leeg = niemand (sinds release M1; iedereen kan alleen met de aparte schakelaar `iedereen`). Hiermee staat een fase eerst alleen bij Bas en Sanne aan.
  
  Een RPC `meldingen_beschikbaar()` vertelt de app alleen of meldingen voor dit account beschikbaar zijn en welke
  soorten. De app toont alleen die soorten (geen grijze "binnenkort"-knoppen).

### 3.8 Versturen: Edge Function `stuur-meldingen`

- **Aanroep:**
  - `private.meldingen_ronde()` (pg_cron, `* * * * *`) plant en claimt.
  - Pas als er geclaimde rijen zijn, roept de ronde de functie aan, via pg_net met het wachtrijgeheim uit Vault.
    Op een rustige minuut is er dus **geen** aanroep.
  - Het adres volgt uit `thuisplanner_wachtrij_url` met de functienaam vervangen (patroon van
    `documenten_opruimen_ronde`). Er komt geen extra Vault-waarde per omgeving bij.
- **Werk:**
  - De functie pakt porties via `private.meldingen_pak(token, max)` met de service-rol, en meldt per rij de uitkomst
    met `meldingen_klaar(id, token, uitkomst, code)`.
  - Ze gebruikt hetzelfde claimtoken en dezelfde termijnen als `_gedeeld/verzendronde.ts`. De logica komt in een
    gedeelde, netwerkvrije module die zonder stack te testen is.
- **Crypto:**
  - aes128gcm (RFC 8291) en VAPID ES256 (RFC 8292) met WebCrypto, omgezet uit `pushproef-stuur.mjs`. Er komt geen
    npm-pakket bij.
  - Het VAPID-token wordt per pushdienst-origin hergebruikt, met een geldigheid van 12 uur.
  - `TTL` per verzending: de resterende geldigheid, `geldig_tot − nu`, afgerond naar beneden en hoogstens 15 minuten.
    Is die ≤ 0, dan gaat de melding niet weg (`gemist`). Zo toont een toestel dat offline was een herinnering nooit
    na de start van de afspraak (§6.2).
  - `Urgency: normal`; voor afspraken met tijd `high`.
- **Uitkomsten:**

| Antwoord pushdienst | Gevolg |
| --- | --- |
| 201/202 | `verzonden`, toestel `last_ok_at`, `failures = 0` |
| 404, 410 | Abonnement verlopen → toestel **verwijderd** |
| 400, 403 (VAPID of sleutel) | `mislukt`, toestel `failures + 1`. Het tellertje gaat naar het dagoverzicht |
| 413 | Kan niet voorkomen (inhoud < 1 kB). `mislukt` |
| 429, 5xx, netwerk | Opnieuw binnen de claimtermijn, hoogstens 3 pogingen, alleen binnen het venster van §6.2 |
| 5 keer op rij mislukt | Toestel `enabled = false`. De app ziet dat bij de volgende start en biedt "opnieuw aanzetten" aan |

- **Geheimen van de functie:** `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (`mailto:` met een adres van
  Bas' keuze), en het bestaande wachtrijgeheim. Elk geheim komt er per omgeving met een eigen akkoord.

### 3.9 Wat ervan te zien is (meten zonder inhoud)

- `dagoverzicht.sql` krijgt per soort het aantal verzonden, gemist, mislukt en overgeslagen meldingen. Ook het aantal
  toestellen (actief, uit, verwijderd) en het aantal accounts per soort aan en uit staat erin.
- Er komen nooit titels, item-id's of endpoints in logboeken of tellingen.
- Logregels van de functie bevatten alleen codes en aantallen.

---

## 4. De vijf soorten meldingen

### 4.1 Overzicht

| # | Soort | Standaard | Moment (standaard) | Keuzes |
| --- | --- | --- | --- | --- |
| S1 | **Agenda-afspraken** | aan | 30 min vooraf; hele dag om 08:00 op de dag | 0, 5, 10, 15, 30, 60, 120 min of 1 dag vooraf; hele dag: uit, op de dag, of de avond ervoor (met tijd) |
| S2 | **Openstaande taken** | aan | één bundel om 08:00, alleen als er iets openstaat | tijd per kwartier 06:00–21:00 |
| S3 | **Nieuw aan jou gegeven taken** | aan | direct (gebundeld per 2 min) | aan/uit |
| S4 | **Verjaardagen en belangrijke dagen** | aan | op de dag om 08:00 | op de dag, 1 dag of 1 week ervoor; tijd per kwartier |
| S5 | **Vakanties** | aan | de avond voor vertrek, 19:00 | 1, 3 of 7 dagen ervoor; tijd per kwartier |

Een **rustige dag geeft geen meldingen**. Een bundel zonder inhoud gaat niet weg, en een eigen actie geeft nooit een
melding.

### 4.2 Teksten

`kort` is de standaard; `details` alleen na een expliciete keuze (§4.7).

| Soort | `kort` (vergrendelscherm, standaard) | `details` |
| --- | --- | --- |
| S1 met tijd | **Afspraak om 15:30** | **15:30 · Zwemles** · Loïs |
| S1 hele dag | **Vandaag: 1 afspraak voor de hele dag** | **Vandaag: Studiedag** |
| S1 eigen privé-afspraak | **Afspraak om 15:30** | **15:30 · Privé-afspraak** (nooit de titel) |
| S2 | **3 taken voor vandaag** | **Vandaag: Gymtas inpakken** en 2 andere taken |
| S2, met een te late taak | **3 taken voor vandaag, 1 te laat** | idem met titel van de eerste |
| S3 | **Er is een taak voor je** | **Sanne gaf je een taak:** Gymtas inpakken |
| S4 | **Vandaag is er een bijzondere dag** / **Over een week: een bijzondere dag** | **Vandaag: Oma jarig** |
| S5 | **Morgen begint de vakantie** | **Morgen: Texel** · nog 3 voorbereidingen open |

- **Titel van de melding:** altijd "Thuisplanner". De tekst hierboven is de body.
- **Lengte:** titel ≤ 80 tekens, tekst ≤ 200 (de service worker kort al in). Er komen geen emoji's in.
- **Namen:** in `details` alleen de naam van een huishoudlid zoals die in de app staat. In `kort` staan nooit namen.
- **Tik:**
  - S1 en S4 openen `#/agenda/<id>/<datum>`;
  - S2 opent het Overzicht;
  - S3 opent `#/taak/<id>`;
  - S5 opent `#/vakanties/<id>`.
  
  Is het item weg of niet meer zichtbaar, dan opent de dag of de lijst met één rustige regel ("Deze afspraak bestaat
  niet meer"). Die regel verraadt niet of het item privé was.

### 4.3 Afspraken

- De herinnering gaat naar de accounts van de afspraak (§3.5). Een privé-afspraak van een ander geeft nooit een
  melding, ook geen "Bezet".
- **Gewijzigd vóór het moment:**
  - de nieuwe tijd geeft een nieuwe `variant`;
  - het oude moment komt in de berekening niet meer voor en gaat dus nooit af.
- **Gewijzigd na een verzonden herinnering:** komt het nieuwe moment nog, dan volgt één nieuwe herinnering. Die heeft
  dezelfde `tag` (`s1:<id>:<datum>`) en vervangt de oude stil op het toestel.
- **Verwijderd, overgeslagen keer of losgemaakt en verplaatst:** de oude keer komt niet meer voor, dus er gaat niets
  af. De losgemaakte keer krijgt zijn eigen herinnering.
- **Al begonnen:** geen herinnering meer, ook niet na een storing (§6.2).

### 4.4 Openstaande taken

- **Wat erin zit:** alleen taken **aan jou** (verantwoordelijke = jouw lid) met een datum van vandaag of eerder, nog
  niet af. Taken zonder verantwoordelijke of zonder datum doen niet mee. Dat is rustiger, en "Overzicht" blijft de
  plek voor de rest.
- **Te laat:** een te late taak telt mee ("1 te laat"), elke dag opnieuw, zolang ze openstaat en de soort aanstaat.
  Wil je dat niet, dan zet je de afwijking van die taak op `uit`.
- Een taak met een eigen moment (§3.4) gaat los, op dat moment, en zit **niet** nog eens in de bundel van die dag.

### 4.5 Verjaardagen en belangrijke dagen

- **Wat telt:** een jaarlijks terugkerende afspraak voor de hele dag. De + maakt "Oma jarig 12 maart" al zo.
- Andere hele-dagafspraken vallen onder S1.
- Een jaarlijkse dag krijgt **alleen** S4, nooit ook S1. Zo komt er geen dubbele melding.
- Komt later besluit 14 (contacten met verjaardagen), dan sluit die aan op dezelfde soort, met een eigen gate 9.

### 4.6 Vakanties

- **Wanneer:** één melding per vakantie, op het gekozen aantal dagen vóór `start_date`.
- **Aantal voorbereidingen:** het aantal open voorbereidingen (taken met `trip_id`, niet af) staat alleen in `details`
  en alleen als het > 0 is.
- **Zonder vertrekdatum** komt er geen melding.
- **Verschoven vertrek:** het nieuwe moment geldt vanzelf.

### 4.7 Wat er op het vergrendelscherm staat (`meldingen.inhoud`)

- Een webapp kan niet zien of het scherm vergrendeld is; dat bepaalt de telefoon. Daarom bepaalt Thuisplanner wat er
  **in** de melding staat.
- **Standaard `kort`:** soort, tijd en aantal, zonder titels of namen.
- **`details`** komt alleen na een expliciete keuze. In de aanzet-stap (§5.3) staan twee keuzes; **`kort` is
  voorgeselecteerd**. Daarna is het altijd te wijzigen onder *Meldingen → Wat er in een melding staat*.
- **Nooit**, ook niet bij `details`:
  - notities, plek, voorbereidingstekst, deelnemers buiten het huishouden of huishoudkennis;
  - de titel van een privé-afspraak;
  - iets van een privé-afspraak van een ander.
- Onder de keuze staat één regel uitleg: *"Op je iPhone kun je ook kiezen dat voorbeelden alleen zichtbaar zijn als je
  telefoon ontgrendeld is (Instellingen → Meldingen → Toon voorvertoning)."*

---

## 5. Schermontwerp

Ontwerpprincipe: rust vóór informatiedichtheid, één focus per scherm. Er komen geen nieuwe tabbladen, badges of
tandwielen. De opmaak volgt de bestaande `Instellingen.tsx` (sectiekoppen, rijen, `kop-samenvatting`, `stil-tekst`).

### 5.1 Plaats

- *Meer → Voor jou → Persoonlijke instellingen* krijgt een vierde rij: **Meldingen**. Die opent
  `#/instellingen/meldingen`.
- Onder "Meldingen" staat een korte stand: "Aan op deze iPhone", "Uit" of "Nog niet aangezet".
- Subpagina's:
  - `#/instellingen/meldingen/afspraken`;
  - `.../taken`;
  - `.../jaarlijks`;
  - `.../vakantie`;
  - `.../rust` (stille uren en vergrendelscherm);
  - `.../toestellen`.
  
  Elk scherm heeft één onderwerp.

### 5.2 Het hoofdscherm Meldingen

```
┌─────────────────────────────────────┐
│ ‹ Instellingen          Meldingen   │
│                                     │
│ Herinneringen op je telefoon, zodat │
│ je minder hoeft te onthouden.       │   ← kop-samenvatting
│                                     │
│ OP DEZE IPHONE                      │
│ ┌─────────────────────────────────┐ │
│ │ Meldingen                  [ ●] │ │   ← één schakelaar: toestel + account
│ └─────────────────────────────────┘ │
│                                     │
│ WAAROVER                            │
│ ┌─────────────────────────────────┐ │
│ │ Afspraken                     › │ │
│ │ 30 min van tevoren              │ │   ← stand in één regel
│ ├─────────────────────────────────┤ │
│ │ Taken voor vandaag            › │ │
│ │ Om 8:00, als er iets openstaat  │ │
│ ├─────────────────────────────────┤ │
│ │ Een taak voor jou        [ ●]   │ │   ← geen keuzes, dus direct een schakelaar
│ ├─────────────────────────────────┤ │
│ │ Verjaardagen en bijzondere    › │ │
│ │ dagen · Op de dag om 8:00       │ │
│ ├─────────────────────────────────┤ │
│ │ Vakanties                     › │ │
│ │ De avond voor vertrek           │ │
│ └─────────────────────────────────┘ │
│                                     │
│ RUST                                │
│ ┌─────────────────────────────────┐ │
│ │ Stille uren en vergrendelscherm›│ │
│ │ 22:00–7:00 · zonder details     │ │
│ └─────────────────────────────────┘ │
│                                     │
│ Je toestellen (2)                 › │   ← tekstlink, alleen bij > 1 toestel
│ Standaard meldingen herstellen      │   ← tekstlink
│                                     │
│ Geldt alleen voor jou. De rest van  │
│ het gezin merkt er niets van.       │   ← stil-tekst
└─────────────────────────────────────┘
```

- **De schakelaar bovenaan:**
  - **Aan** vraagt toestemming op dit toestel, registreert het toestel en zet `meldingen.aan = true`.
  - **Uit** zet dit toestel uit. Het account blijft aan voor de andere toestellen.
  - "Alles uit op al je toestellen" staat op het scherm *Je toestellen*.
- **Zonder toestemming** zijn "Waarover" en "Rust" zichtbaar maar gedimd. Daaronder staat één zin: *"Zet meldingen aan
  om te kiezen waarover."* Wie al eerder keuzes maakte, ziet die gewoon.
- **Kan het toestel geen push** (Safari zonder beginscherm, iOS < 16.4), dan vervangt één blok de schakelaar:
  *"Op de iPhone werken meldingen als je Thuisplanner op je beginscherm zet. Tik op Deel en kies 'Zet op
  beginscherm'."*
- **Weigering:** heeft de gebruiker toestemming eerder geweigerd, dan volgt één zin hoe je dat in de instellingen van
  de telefoon terugdraait. Thuisplanner vraagt niet opnieuw.

### 5.3 Meldingen aanzetten (de enige plek waar toestemming wordt gevraagd)

1. Tik op de schakelaar. Eerst verschijnt **onze** uitleg (een vel, nog geen systeemvraag):
   ```
   Meldingen aanzetten
   Thuisplanner herinnert je aan afspraken, taken die
   vandaag openstaan, taken die iemand aan jou geeft,
   verjaardagen en vakanties. Niet 's nachts (22:00–7:00).

   Wat mag er in een melding staan?
   (●) Alleen de soort en tijd     "Afspraak om 15:30"
   ( ) Ook titel en naam            "15:30 · Zwemles · Loïs"
   Je telefoon toont meldingen soms ook als hij vergrendeld is.

   [ Doorgaan ]        Niet nu
   ```
2. **Doorgaan** toont de systeemvraag van de telefoon (`Notification.requestPermission()`, binnen de tik).
3. **Toegestaan:**
   - `pushManager.subscribe` met de publieke sleutel;
   - `register_push_device` met het label en de tijdzone;
   - `meldingen.inhoud` wordt de gekozen waarde (ook `kort`: de keuze is dan expliciet vastgelegd).
   
   Daarna volgt de bevestiging *"Meldingen staan aan op deze iPhone."* en een knop **"Stuur een proefmelding"**. Die
   proefmelding gaat via de server, dus het hele pad wordt getoetst.
4. **Geweigerd:** de schakelaar gaat terug op uit, met de zin uit §5.2.

Toestemming wordt **nooit** gevraagd bij het eerste openen of in de onboarding (besluit 16). De enige andere ingang is
de regel "Herinnering" bij een item (§5.6), als meldingen nog uit staan. Die verwijst naar dit scherm.

### 5.4 Een soort instellen (voorbeeld: Afspraken)

```
┌─────────────────────────────────────┐
│ ‹ Meldingen             Afspraken   │
│                                     │
│ Herinneringen                [ ●]   │
│                                     │
│ AFSPRAKEN MET EEN TIJD              │
│ ( ) Op het moment zelf              │
│ ( ) 5 minuten van tevoren           │
│ ( ) 15 minuten van tevoren          │
│ (●) 30 minuten van tevoren          │
│ ( ) 1 uur van tevoren               │
│ ( ) 2 uur van tevoren               │
│ ( ) 1 dag van tevoren               │
│                                     │
│ AFSPRAKEN VOOR DE HELE DAG          │
│ (●) Op de dag, om  [ 8:00 ▾ ]       │
│ ( ) De avond ervoor, om [19:00 ▾]   │
│ ( ) Geen herinnering                │
│                                     │
│ Voor afspraken waar jij bij bent,   │
│ of die voor het hele gezin zijn.    │
│ Per afspraak kun je afwijken.       │   ← stil-tekst
└─────────────────────────────────────┘
```

- 10 minuten blijft geldig in de database, maar staat niet in de lijst: zeven keuzes zijn genoeg.
- Elke wijziging slaat direct op (`set_preference`) met de korte melding *"Opgeslagen"*. Bij een fout:
  *"Niet opgeslagen: geen verbinding"*. Nooit stil falen; dat is de regel "een instelling werkt meteen en zichtbaar"
  van besluit 20.
- *Taken voor vandaag*, *Verjaardagen* en *Vakanties* hebben dezelfde opbouw: een schakelaar, één keuzelijst en één
  tijd.

### 5.5 Rust, en je toestellen

- **Stille uren en vergrendelscherm:**
  - een schakelaar "Stille uren", met *van* en *tot* per kwartier;
  - één zin: *"Herinneringen voor afspraken die zelf in je stille uren vallen, komen wel."*;
  - de keuze `kort` of `details` uit §4.7, met dezelfde voorbeelden.
- **Je toestellen:**
  - een lijst met per toestel een label en "laatst bereikt" ("iPhone · vandaag", "Computer · 3 dagen geleden"), het
    eigen toestel gemarkeerd met "dit toestel";
  - per toestel een schakelaar en **Verwijderen**;
  - onderaan **"Alle meldingen uit"** (`meldingen.aan = false`), met de zin *"Je keuzes blijven bewaard."*
- **Standaard meldingen herstellen:** `reset_preferences('meldingen')`, na één bevestiging. Afwijkingen per item
  blijven bewaard; dat staat in de bevestiging.

### 5.6 Afwijken bij een afspraak of taak

In het bestaande detailvenster (`DetailVenster`) komt **één regel**, onder de bestaande gegevens:

```
 Herinnering          30 min van tevoren ›     ← standaard: grijs, met "(standaard)"
```

- **Tik** opent een klein keuzevel:
  - **Standaard** (de huidige standaard, uitgeschreven);
  - **Geen herinnering**;
  - de lijst minuten vooraf (afspraak met tijd), of **Op een ander moment…** (dag en tijd: afspraak zonder tijd,
    taak);
  - bij een reeks daarna: *"Alleen deze keer"* / *"Elke keer"*.
- **Wanneer de regel er staat:**
  - alleen als meldingen voor dit account beschikbaar zijn;
  - niet bij een privé-afspraak van een ander. Die opent niet eens: ze is "Bezet".
  
  Staan meldingen op dit toestel uit, dan toont de regel *"Meldingen staan uit"* en verwijst ze naar §5.2.
- **Taken:** het detailvenster van een taak toont de regel alleen als de taak aan jou is gegeven of een datum heeft.
  Bij andere taken staat alleen **Herinner mij…**, voor een eigen moment. Zo kun je ook een taak van een ander voor
  jezelf onthouden.
- Het venster zegt één keer, klein: *"Alleen voor jou."*

---

## 6. Betrouwbaarheid en randgevallen

### 6.1 Geen dubbele meldingen

1. **Unieke sleutel** per toestel, soort, item, keer en variant in `notification_log`. De claim is
   `insert … on conflict do nothing returning id`. Twee rondes tegelijk (een trage pg_cron-run, een handmatige ronde)
   versturen dus nooit dubbel.
2. **Claimtoken en termijn** (patroon `verzendronde.ts`):
   - wat geclaimd is maar niet aan de pushdienst gegeven, gaat terug;
   - een onzekere uitkomst (de pushdienst kreeg het verzoek, het antwoord kwam niet) wordt hoogstens één keer
     herhaald, binnen het venster van §6.2.
3. **`tag` op het toestel** (`soort:item:datum`) met `renotify: false`: een zeldzame tweede verzending vervangt de
   eerste stil. Dat geldt ook na een gewijzigde afspraak (§4.3).
4. **Geen overlap tussen soorten:**
   - een jaarlijkse dag alleen als S4;
   - een taak met een eigen moment niet nog eens in de bundel;
   - "aan jou gegeven" en de dagbundel op dezelfde ochtend mogen allebei: ze zeggen iets anders.
5. **Meerdere toestellen:** elk toestel krijgt de melding één keer. Wie het dubbel vindt, zet een toestel uit (§5.5).

### 6.2 Gemist is gemist

- **Het zoekvenster verschilt per soort.** De planner zoekt in (nu − terugkijken, nu + 1 min], met het
  terugkijken gelijk aan het vervalvenster. Er is niets vooruit ingepland, dus een uitgevallen ronde kan alleen zo
  worden ingehaald:

  | Soort | Terugkijken = vervalvenster | `geldig_tot` |
  | --- | --- | --- |
  | S1 afspraak met tijd | 10 min | het vroegste van `fire_at` + 10 min en de start van de afspraak + 2 min |
  | S1 hele dag, S2, S4, S5 (bundels en dagmomenten) | 60 min | `fire_at` + 60 min |
  | S3 aan jou gegeven | 30 min (vanaf de outboxrij) | aangemaakt + 30 min |
  | Eigen moment (`item_reminders`) | 10 min, of 60 min zonder tijd van een afspraak | idem |

- **Waarom "start + 2 min":** bij de keuze "op het moment zelf" (0 minuten vooraf) is `fire_at` gelijk aan de start.
  Zonder die marge zou een ronde die een paar seconden later draait, de herinnering altijd als `gemist` afhandelen.
  Een herinnering komt dus hoogstens 2 minuten na de start van de afspraak, ook bij 0 of 5 minuten vooraf. De
  plannertests dekken 0, 5 en 10 minuten vooraf, met de ronde precies op, 1 minuut na en 3 minuten na de start.
- Wat na `geldig_tot` nog niet verstuurd is, krijgt de status `gemist` en gaat **niet** meer weg. Zo komt er geen
  stortvloed na een storing. Een ochtendbundel om 8:40 is nog nuttig; om 11:00 niet meer.
- De pushdienst krijgt `TTL` = `geldig_tot − nu` (hoogstens 15 min, §3.8). Een toestel dat langer offline is, krijgt
  een vervallen herinnering dus nooit meer. De service worker kan een ontvangen push niet weggooien
  (`userVisibleOnly`); daarom is de `TTL` de enige plek waar dit kan.

### 6.3 Stille uren

- Gerekend in de tijdzone van het toestel.
- Valt `fire_at` in de stille uren, dan schuift de melding naar het einde ervan (`tot`), met dezelfde sleutel. De
  bundeltekst wordt op dat moment opnieuw opgebouwd.
- **Uitzondering:** een herinnering voor een afspraak die zelf in de stille uren begint, gaat op haar eigen moment
  (A7).
- Een melding die door de stille uren pas na de start van haar afspraak zou komen, vervalt (`overgeslagen`).

### 6.4 Herhaling, wijzigingen en verwijderen

| Situatie | Gedrag |
| --- | --- |
| Reeks (dagelijks, wekelijks, maandelijks, jaarlijks) | Elke keer apart, via `voorkomens_in_venster` |
| Eén keer overgeslagen (`event_exceptions`) | Geen herinnering voor die keer |
| Eén keer losgemaakt en verplaatst | Herinnering op het nieuwe moment. De afwijking "alleen deze keer" geldt voor de oorspronkelijke datum en gaat mee (`original_date`) |
| Reeks met einddatum | Niets na `recurrence_until` |
| Afspraak verplaatst | Nieuwe `variant`, het oude moment vervalt vanzelf |
| Afspraak verwijderd (`deleted_at`) of uit het huishouden | Niets meer |
| Gedeeld → privé gemaakt | Vanaf de eerstvolgende ronde alleen nog voor de eigenaar, zonder titel |
| Deelnemer weggehaald | Die persoon krijgt niets meer |
| Taak afgevinkt, verwijderd of aan een ander gegeven | Valt uit de bundel; "aan jou gegeven" vervalt bij verzenden |
| Vakantie verschoven of zonder datum | Nieuw moment, of niets |
| Huishouden van tijdzone gewisseld | Alles rekent vanaf de volgende ronde in de nieuwe zone |
| Zomer- en wintertijd | Per voorkomen omgezet; getest op de nachten van 28 maart en 31 oktober 2027 |

### 6.5 Rechten op het moment van verzenden

- Op **drie** momenten gelden vier controles: vlak vóór de claim, in `meldingen_pak` bij het uitgeven aan de functie
  (ook bij een herhaling of een oude claim), en bij het opbouwen van de tekst, die pas in `meldingen_pak` gebeurt.
  Faalt een controle in `meldingen_pak`, dan krijgt de rij de status `overgeslagen` en wordt een eventuele tekst
  gewist. Een titel die net privé werd, kan dus niet meer weg via een tekst die eerder was opgebouwd:
  1. het account is **nu** actief lid van het huishouden van het item;
  2. het lid is volwassen en niet gearchiveerd;
  3. het account mag het item zien (dezelfde logica als `event_details_visible` / `can_read`);
  4. de soort staat aan in `meldingen_config`.
- **Verlies van toegang** (lid gearchiveerd, account uit het huishouden, account verwijderd): per direct niets meer.
  Toestellen en voorkeuren verdwijnen met het account (cascade).

### 6.6 Verlopen abonnementen en opruimen

| Situatie | Wat er gebeurt |
| --- | --- |
| Pushdienst zegt 404/410 | Toestel direct verwijderd |
| 5 mislukkingen op rij | Toestel uit. De app ziet het bij de volgende start en biedt opnieuw aanzetten aan |
| Toestel 60 dagen niet geopend (`last_seen_at`) | Verwijderd (pg_cron, dagelijks) |
| Uitloggen | De app roept eerst `unregister_push_device` aan en zegt het abonnement op (`unsubscribe`) |
| Toestemming ingetrokken in de telefoon | Bij elke start vergelijkt de app `Notification.permission` en `getSubscription()` met de server (via `endpoint_hash`) en ruimt op |
| Abonnement vernieuwd door de browser (`pushsubscriptionchange`) | De service worker schrijft het nieuwe abonnement niet zelf naar de server: hij heeft geen sessie, en een geheim in de service worker is verboden. De app registreert het opnieuw bij de volgende start. ⚠️ Safari stuurt deze gebeurtenis niet altijd; het startpad vangt dat op |
| Abonnement weg maar toestemming nog aan | De app abonneert stil opnieuw bij de start. ⚠️ Op iOS te bewijzen in fase 2: mag `subscribe` zonder tik als de toestemming er al is? Zo niet, dan één rustige regel op het Meldingenscherm: "Meldingen opnieuw aanzetten" |
| Ander account op hetzelfde toestel | `register_push_device` zet het endpoint over. Het vorige account krijgt er niets meer op |
| Verzendlog | 14 dagen; de inhoud (`payload`) is leeg zodra de status definitief is |
| Outbox | Verwerkte rijen na 2 dagen |

### 6.7 Storingen en noodstop

- `meldingen_config.actief = false` zet alle meldingen uit zonder nieuwe build; `soorten_aan` doet hetzelfde per
  soort. Beide zijn één SQL-regel, met akkoord.
- Valt pg_cron of de functie uit, dan komen er geen meldingen, en na herstel ook geen inhaalgolf (§6.2). Het
  dagoverzicht toont dat de teller "verzonden" op nul stond.
- De functie draait niet als de ronde geen werk vindt. Een kapotte functie geeft `mislukt` en houdt de database niet
  op.

---

## 7. Privacy en beveiliging

### 7.1 Gegevens en verwerkers

| Gegeven | Waar | Wie kan erbij | Bewaartermijn |
| --- | --- | --- | --- |
| Abonnement (endpoint, sleutels) | `push_devices` | Alleen de service-rol (functie). De app nooit | Tot verwijderen, 404/410, 60 dagen ongebruikt, uitloggen of account weg |
| Voorkeuren | `account_preferences` | Alleen het eigen account | Met het account |
| Afwijkingen per item | `item_reminders` | Alleen het eigen account | Met het account of het item |
| Toewijzingen (id's) | `notification_outbox` | Niemand via de API | 2 dagen |
| Verzendlog | `notification_log` | Niemand via de API | 14 dagen; tekst direct leeg na afhandeling |
| Inhoud van een melding | Versleuteld onderweg (RFC 8291) | De pushdienst kan de inhoud **niet** lezen; alleen het toestel | Bij de pushdienst hoogstens `TTL` 15 min |

- **Nieuwe verwerkers:** de pushdiensten van Apple, Google en Mozilla. Ze zien het endpoint, het tijdstip en de
  grootte, maar niet de inhoud.
- **Privacyverklaring:** krijgt een alinea over push (V8/W4), vóór de eerste gezinnen. Die alinea is een taak van Bas
  (publicatie).
- **Export (AVG):** `avg-export.sql` neemt `push_devices` mee zonder endpoint en sleutels (alleen label, tijdzone en
  data), plus `item_reminders` en de `meldingen.*`-voorkeuren.
- **Verwijderen:** het verwijderscript neemt alle nieuwe tabellen mee (cascade op het account), met een test.

### 7.2 Gate 9 "meldingen": tegenproeven

Elke tegenproef wordt een keer bewust stukgemaakt en moet dan falen.

1. Account A leest of wijzigt de toestellen, voorkeuren, afwijkingen en het log van B niet. Dat geldt ook als A
   eigenaar van het huishouden is.
2. Geen enkele RPC of view geeft een endpoint, `p256dh` of `auth` terug, ook niet het eigen endpoint.
3. Een privé-afspraak van B geeft A **geen** melding, geen aantal, geen "Bezet" en geen verschil in een bundel. Ook
   niet als A deelnemer is gemaakt.
4. Een eigen privé-afspraak geeft bij `details` nooit de titel.
5. Notities, plek en voorbereiding komen in geen enkele `payload` voor (controle op alle soorten, met unieke
   merkteksten in de testdata).
6. Een gearchiveerd lid, een lid dat het huishouden verliet en een verwijderd account krijgen niets meer, ook als de
   melding al gepland was.
7. Een account in huishouden X krijgt nooit iets over huishouden Y, ook niet met een bekend item-id in
   `item_reminders`.
8. `set_item_reminder` op een item dat je niet mag zien, geeft dezelfde fout als een onbekend id.
9. Een eigen actie geeft nooit een melding (S3 met actor = verantwoordelijke).
10. De outbox bevat geen titel of inhoud.
11. `kort` bevat geen titel en geen naam (controle op alle soorten).
12. Een kind zonder account krijgt nooit een toestel, voorkeur of melding.
13. **Intrekken tussen claim en verzenden:** claim een melding met `details` voor een gedeelde afspraak. Maak de
    afspraak dan privé, archiveer het lid of haal het account uit het huishouden, en roep pas daarna `meldingen_pak`
    aan (ook als herhaling van een oude claim). Er gaat niets weg, de rij is `overgeslagen` en `payload` is leeg.
14. **Ontvangers:** een gedeelde afspraak met alleen een kind als deelnemer gaat naar alle volwassen accounts. Een
    afspraak met een kind en één ouder gaat alleen naar die ouder.
15. **Toewijzing:** een titel- of datumwijziging door een ander aan een taak van jou (met hetzelfde
    `assignee_member_id` meegestuurd) geeft geen outboxrij.

### 7.3 Beveiliging

- **De privésleutel (VAPID):**
  - alleen als Supabase-geheim van `stuur-meldingen` en in de wachtwoordkluis van Bas;
  - nooit in de repository, een `VITE_`-variabele, een workflow of een log;
  - `staging-build.ts` weigert `VITE_…PRIVATE…` al.
- **Aanroepen van de functie:** alleen met het wachtrijgeheim (zoals `stuur-uitnodiging`). Zonder geheim volgt 401,
  zonder verdere informatie.
- **Toegelaten endpoints:** een vaste lijst met hosts van pushdiensten:
  - `*.push.apple.com`;
  - `fcm.googleapis.com`;
  - `updates.push.services.mozilla.com`;
  - `*.notify.windows.com`.
  
  Elk ander endpoint wordt geweigerd. Zo kan de functie niet als doorgeefluik naar willekeurige adressen dienen
  (SSRF).
- **Security definer-functies** hebben een vaste `search_path`, een rechtencontrole binnen de functie, en `execute`
  alleen voor `authenticated` (RPC's) of niemand (`private.*`).
- **Grenzen tegen misbruik:**
  - 10 toestellen per account;
  - 1 proefmelding per minuut per toestel;
  - 200 afwijkingen per account;
  - endpoint ≤ 1.000 tekens.
- **Adressen in een melding** bevatten alleen een id en een datum, nooit tekst. De service worker opent alleen adressen
  binnen de eigen app (`veiligAdres`).

---

## 8. Gefaseerd bouwplan met acceptatiecriteria

**Spelregels:**
- Elke fase landt in een eigen Draft PR naar `thuisplanner-staging`, met volledige CI en een Codex-review.
- Elke migratie wordt eerst gerepeteerd op een kopie van de laatste export (generale repetitie).
- De volgorde is altijd **eerst de migratie online, dan de merge** (de uitrolblokkade).
- Het migratienummer komt van de regie.
- Er staat hoogstens één migratie tegelijk in de wachtrij.

### Fase 0: ontwerp en besluit (2–4 december)

| Wat | Acceptatie |
| --- | --- |
| Dit document; Codex-review; voorstel op het regiebord | Codex heeft beoordeeld en de bevindingen zijn verwerkt of beargumenteerd afgewezen. Bas heeft B1–B6 (§10) beslist |
| Besluit 20 aangevuld (vergrendelscherm, soorten, planning) in `productkompas-beslissingen.md` en de roadmap | Tekst gecommit met akkoord; geen tegenstrijdigheid meer met §1 |

### Fase 1: fundament, alleen lokaal (3–16 december, drie sporen parallel)

| Spoor | Inhoud | Dagen |
| --- | --- | --- |
| 1a Database | Eén migratie "meldingen": sleutels, `push_devices`, `item_reminders`, `notification_outbox` + trigger, `notification_log`, `meldingen_config`, `voorkomens_in_venster`, planner, ronde, pak/klaar/los, opruimen, pg_cron; RLS; gate 9 | 4 |
| 1b Functie | `stuur-meldingen`: WebCrypto-versleuteling en VAPID, netwerkvrije rondemodule, foutafhandeling, nep-pushdienst voor tests | 2 |
| 1c App | Meldingenscherm (§5.1–5.5), aanzetten, registreren, opruimen bij start en uitloggen, adressen `#/agenda/<id>/<datum>` en `#/taak/<id>`, demo met geheugenopslag, `sw.js` (`renotify`, `timestamp`) | 3 |
| 1d Integratie | De drie samen op de lokale stack; generale repetitie | 1,5 |

**Contract eerst (dag 1, ±1 pagina in de notitiemap):** tabellen, RPC-handtekeningen, sleutels, `payload` en
foutcodes. Daarna raken de sporen elkaars bestanden niet:
- 1a: `supabase/migrations`, `supabase/tests`;
- 1b: `supabase/functions/stuur-meldingen`, `_gedeeld`;
- 1c: `app/`.

**Acceptatie fase 1:**
1. Gate 9 "meldingen": alle tegenproeven van §7.2 groen, lokaal en in CI, elk aantoonbaar stuk te maken.
2. Plannertests met een vaste klok:
   - elke rij van §6.4;
   - de nachten van zomer- en wintertijd;
   - stille uren over middernacht;
   - een toestel in een andere zone;
   - het venster van 10 en 60 minuten;
   - de uitzondering van A7.
3. Idempotentie:
   - twee rondes tegelijk geven 0 dubbele claims (1.000 herhalingen);
   - crash na de claim: hoogstens één herhaling, binnen het venster;
   - een gewijzigde afspraak na verzending: precies één nieuwe melding, met dezelfde `tag`.
4. Functie:
   - versleuteling en ontsleuteling rond met de bestaande WebCrypto-referentietest;
   - 404/410 verwijdert het toestel;
   - 429/5xx wordt herhaald, hoogstens 3 keer;
   - een endpoint buiten de lijst wordt geweigerd;
   - geen titel in een logregel (test).
5. App:
   - e2e lokaal: aanzetten (met een nagebootste toestemming), de keuze `kort`/`details`, een soort wijzigen →
     "Opgeslagen", uitloggen → het toestel weg;
   - een privé-afspraak van een ander toont geen regel "Herinnering";
   - een oude app (zonder de nieuwe kolommen) blijft werken tegen de nieuwe database.
6. Eén echte push van de lokale stack naar een eigen toestel via een tunnel kan niet: de stack is niet publiek.
   **Daarom geldt deze test pas in fase 2.**
7. `npm test`, de e2e en `statisch.js` zijn groen. Er zijn geen time-outs verhoogd en geen tests verzwakt.

**Geen** staging, geen bèta en geen geheimen in fase 1. De bèta-sporen V1–V11 gaan voor bij elke review- of
akkoordvraag.

### Fase 2: intern op staging (vanaf ±17 december, na de bètastart)

**Akkoorden, elk apart:**
1. de migratie op staging (`verbinding.ps1`, dry-run en nacontrole);
2. de functie `stuur-meldingen` uitrollen;
3. de geheimen `VAPID_*` en `VAPID_SUBJECT`;
4. `meldingen_config.alleen_accounts` = Bas en Sanne;
5. de merge van de app-PR (= uitrol), met `VITE_MELDINGEN=aan`.

**Acceptatie fase 2** (met de bestaande pushproef-checklist, uitgebreid):
1. Op beide iPhones (beginscherm-app) en een computer: aanzetten zonder enig bestand of PowerShell; de proefmelding
   komt aan.
2. Vijf werkdagen echt gebruik, met in totaal:
   - **0** meldingen over een privé-afspraak van een ander;
   - **0** dubbele meldingen op één toestel;
   - **0** meldingen in de stille uren (behalve A7);
   - **0** titels bij `kort`.
3. **Aankomst op het toestel, niet alleen overdracht.** `verzonden` (HTTP 201/202) bewijst alleen dat de pushdienst
   het bericht aannam. Daarom is er een aparte proefreeks:
   - ten minste 20 geplande herinneringen per iPhone, verspreid over de dagen en de toestanden (open, achtergrond,
     dicht, vergrendeld, na een herstart);
   - per melding het verwachte moment (uit het log) en het waargenomen moment op het toestel, bijgehouden in de
     checklist;
   - norm: ≥ 95% komt binnen 1 minuut (afspraken) of 5 minuten (bundels) aan, en er wordt **geen** melding gemist.
   
   Het dagoverzicht telt daarnaast de serveruitkomsten (verzonden, gemist, mislukt). Die tellingen zijn een signaal,
   geen bewijs van aankomst.
4. Een afspraak verplaatsen, verwijderen, één keer overslaan of een reeks inkorten levert precies het gedrag van §6.4.
   Dat is handmatig nagelopen met de checklist.
5. Uitloggen, toestemming intrekken, de app verwijderen van het beginscherm: het toestel is aantoonbaar binnen één
   dag weg uit `push_devices` (via 410 of `last_seen_at`).
6. De noodschakelaar werkt binnen 1 minuut (proef met één SQL-regel, met akkoord).
7. Werkt door de kerst heen zonder ingrijpen. Het dagoverzicht toont geen `mislukt` boven 2% per dag.

### Fase 3: gezinnen in de bèta (ma 11 januari 2027; of 4 januari bij keuze B in §10 B1)

**Akkoorden:** migratie, functie, geheimen en schakelaar op het bèta-project. Daarnaast publiceert Bas de alinea in
de privacyverklaring.

**Acceptatie:**
- fase 2 groen, zonder openstaande P1-bevindingen;
- de privacyverklaring noemt push;
- de testersuitleg legt "op het beginscherm zetten" uit;
- `iedereen` aan (sinds release M1; een lege `alleen_accounts` is niemand);
- in de eerste week dezelfde nulnormen als fase 2, gemeten in het dagoverzicht van de bèta.

### Fase 4: afwijken per afspraak of taak (gezinnen ma 18 januari 2027)

- De tabel `item_reminders` bestaat al sinds fase 1; deze fase brengt alleen de app (§5.6). Er komt geen migratie bij.
- Volgorde: eerst een week intern, dan voor de gezinnen.

**Acceptatie:**
1. Een afwijking geldt alleen voor wie haar zette: een test met twee accounts op dezelfde afspraak.
2. "Alleen deze keer" en "elke keer" bij een reeks kloppen, ook na losmaken.
3. Een taak zonder datum krijgt een eigen herinnering.
4. De afwijking `uit` haalt een taak uit de dagbundel.

### Fase 5: opruimen en vervolg

- **Opruimen:**
  - de pushproef weg: `VITE_PUSHPROEF`, `PushProef.tsx`, `MetPushproef.tsx`, `pushproef-stuur.mjs`, de README-sectie;
  - de Pages-variabele (met akkoord).
- **Vervolg (eigen besluiten, buiten dit pakket):**
  - activiteit en samenvattingen (B2, alleen nieuwe triggers in de outbox);
  - taken met tijd (TK, gebruikt `item_reminders`);
  - APNs voor de hybride app (`kanaal = 'apns'`, gate 9 opnieuw voor dat toesteltype);
  - contacten met verjaardagen (besluit 14).

**Totaal:** ±10,5 werkdagen Claude voor fase 1, plus 1,5 dag voor fase 4. Het knelpunt is de review- en akkoordtijd
van Bas, niet de bouwtijd.

---

## 9. Akkoorden (elk apart, nooit gebundeld)

| # | Handeling | Fase |
| --- | --- | --- |
| 1 | Push van deze branch en de Draft PR (staande toestemming A) | 0 |
| 2 | Docs-wijziging besluit 20 / roadmap committen en mergen | 0 |
| 3 | Push en Draft PR per spoor (staande toestemming A) | 1 |
| 4 | Migratie "meldingen" op staging | 2 |
| 5 | Functie `stuur-meldingen` op staging | 2 |
| 6 | Geheimen `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` op staging (Bas voert de privésleutel zelf in; niemand anders ziet of verplaatst hem) | 2 |
| 7 | `meldingen_config` (accounts, soorten) op staging | 2 |
| 8 | Merge app-PR + `VITE_MELDINGEN=aan` (Pages-variabele) | 2 |
| 9 | 4–8 opnieuw op het bèta-project | 3 |
| 10 | Privacyverklaring met de push-alinea publiceren | 3 |
| 11 | Opruimen pushproef en de Pages-variabele `VITE_PUSHPROEF` | 5 |

Er komt geen nieuwe kostenpost en geen nieuw account bij een externe dienst.

---

## 10. Beslispunten voor Bas

**Besloten op 3 december 2026** (Bas, via het regiebord):
- **B1:** *"Planning A: lokaal bouwen vóór 14 december, intern vanaf 17 december, gezinnen 11 januari, afwijken per
  item 18 januari"*.
- **B2–B6:** *"Ja, B2–B6 zoals geadviseerd"*.

Deze besluiten gelden voor de productkeuzes. Ze zijn geen akkoord voor een commit, push, merge, migratie, geheim of
uitrol (§9).

| # | Beslissing | Opties | Advies |
| --- | --- | --- | --- |
| **B1** | **Planning** | **A:** lokaal bouwen vóór 14 december, intern vanaf ±17 december, gezinnen ma 11 januari, afwijken per item 18 januari. **B:** idem, gezinnen al ma 4 januari (interne test korter, deels in de kerst). **C:** toch op 14 december bij de gezinnen (B1 uit de bijlage) | **A.** B kan als de interne test vanaf 17 december zonder enige fout loopt. C raad ik af: het concurreert met V1–V11 om migratie, review en jouw akkoorden |
| B2 | Vergrendelscherm standaard `kort`, `details` alleen na een expliciete keuze in de aanzet-stap (A2) | ja / nee | Ja |
| B3 | Verjaardagen en belangrijke dagen = jaarlijks terugkerende hele-dagafspraken (A3) | ja / nee | Ja |
| B4 | Alle vijf soorten standaard aan, met de momenten van §4.1 (A5) | ja / anders | Ja |
| B5 | `item_reminders` in de eerste migratie; de app voor afwijken per item in fase 4 (A4) | ja / nee | Ja |
| B6 | Afspraakherinneringen voor afspraken binnen de stille uren komen toch, zonder aparte schakelaar (A7) | ja / nee | Ja |

---

## 11. Productkompas-toets

| Vraag | Antwoord |
| --- | --- |
| Principes | 1 (meer gemak dan gedoe: geen bestanden of PowerShell), **2** (rust: één scherm, standaard rustig, een rustige dag is stil), 3 (eenmaal instellen, alle toestellen), **6** (aandacht: vijf soorten met waarde, bundelen, stille uren, gemist is gemist), **7** (account ≠ lid: kinderen zonder account krijgen niets), 9 (geen "wie deed meer"-meldingen), 10 (geen gebruik van gegevens buiten de melding) |
| Neemt het werk weg? | Ja: niet meer zelf onthouden wanneer de afspraak is, wat er vandaag openstaat, wie jarig is en wat er vóór vertrek moet |
| Kan het eenvoudiger? | Ja, en dat doen we: één hoofdschakelaar, per soort één keuze, afwijken per item verborgen achter één regel. Geen activiteit, samenvattingen of niveaus (M8) in dit pakket |
| Aandacht, controle, privacy | Toestemming pas na eigen keuze (besluit 16). Standaard zonder details op het vergrendelscherm. De server dwingt privacy af bij verzenden. Alles per account (M2) |
| Bewijs | De pushproef van 2 december (iPhone Bas). De interne test van fase 2 met meetbare nulnormen. In de bèta per soort het aan/uit-gebruik (zonder inhoud) |
| Gates | Besluit 16 (pushproef: 24 uur en Sanne nog open in P0; gate 9 "meldingen"), besluit 20 (gate "Persoonlijke instellingen": nieuwe sleutels, `item_reminders`). Beide vóór de migratie op staging |
| Ultieme toets | Ja |
