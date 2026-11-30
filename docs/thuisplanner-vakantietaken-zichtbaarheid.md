# Thuisplanner: wanneer vakantietaken zichtbaar worden (voorstel, P7)

- **Status:** voorstel van 25 november 2026, **op dezelfde dag goedgekeurd door Bas** (B1–B9), met aanvullingen bij
  B3, B6 en B8 en een nieuw uitgangspunt over personalisatie (§8). Akkoord om P7c lokaal te bouwen en te testen in een
  aparte sessie. Er is niets gebouwd, gemigreerd of uitgerold; commits, pushes, merges, uitrol en online migraties
  vragen elk een afzonderlijk akkoord.
- **Opdracht:** een probleem uit dagelijks gebruik. Voorbereidingen zonder datum (`tasks.trip_id`) staan meteen in
  Agenda → Taken ("Zonder datum") en op het Overzicht, terwijl de vakantie nog ver weg is.
- **Basis:** `thuisplanner-staging` op `4288909`, de geteste stand met PR #55, #56 en #58.
- **Gelezen:** `PRODUCT_PRINCIPLES.md`, `docs/productkompas-beslissingen.md` (besluit 19), `docs/roadmap.md` (ook
  de versie op `thuisplanner-besloten-beta`, met P7 en P8), `docs/thuisplanner-vakanties.md` (D9, R4, §6.1 en §6.5).
- **Code bekeken:** `lib/vandaag.ts`, `screens/Agenda.tsx`, `components/ZonderDatum.tsx`, `lib/filter.ts`,
  `lib/vakantie.ts`, `screens/Vakanties.tsx`, `screens/Vandaag.tsx`, `components/VakantieVensters.tsx` en
  `components/DetailVenster.tsx`. Verder `sync/thuisplanner-sync.js` en de migraties `20261025120000_vakanties.sql`,
  `20261027120000_paklijsten.sql` en `20261111120000_plannen.sql`. Ook `staging/export.mjs` en `avg-export.sql` (P4).

## 0. Eerst gemeld: botsingen met eerdere besluiten

| # | Botsing | Waarom het ertoe doet | Voorstel |
| --- | --- | --- | --- |
| K1 | **R4 / §6.1** van het vakantieontwerp zegt nu: een voorbereiding is zichtbaar "in de Agenda (op de dag of onder 'Taken zonder datum')". Ook §3 en de lege tekst in Vakanties ("Het verschijnt ook in de Agenda") zeggen dat. | Jouw vraag draait dit om voor taken zonder datum. Dat mag, maar dan moet het expliciet besloten worden, zoals bij D11 → D11b. | R4 krijgt een aanvulling **R4b** (§1). D9 (voorbereidingen zijn gewone taken, `tasks.trip_id`) blijft ongewijzigd. |
| K2 | **Besluit 19** noemt "zonder datum" als vaste groep op het Overzicht. | Er verdwijnen taken uit die groep. Daar is al een voorbeeld van: taken uit plannen zonder datum staan ook niet op het Overzicht. | Geen botsing met de maxima: de 3 afspraken, de 5 taken en de vaste volgorde blijven precies zo. Alleen *welke* taken meedoen, verandert. |
| K3 | **Besluit 20** gaat over persoonlijke instellingen per account. | Deze instelling is gedeeld: ze hoort bij de vakantie, niet bij een account. | Niet in `account_preferences`, maar als kolom op `trips` en `tasks`. Beide partners zien hetzelfde. |
| K4 | **Privacy** (de regel "Privacy volgt de situatie", gate 9). | "Alleen bij de vakantie" kan klinken als *privé*. Dat is het niet. | Verbergen is weergave, geen afscherming. Elk lid kan de taak blijven lezen. De tekst zegt "In Agenda", nooit "Zichtbaar voor" (§3.4). |

| K5 | **Personalisatie** wordt een steeds belangrijker uitgangspunt (Bas, 25 november). | Wanneer een vakantietaak *actueel* wordt, is gedeelde kennis over de vakantie. *Welke* taken iemand in zijn lijsten wil zien, is een persoonlijke weergavekeuze (besluit 20). Die twee mogen niet in één kolom of één regel vermengd raken. | Twee lagen (§4.3): de gedeelde relevantie (P7c, op `trips`/`tasks`) en een persoonlijk weergavebeleid per soort taak, dat P7c alleen als vaste standaard in de code heeft (§4.7). |

Geen van deze punten botst met het Productkompas zelf. K1 is goedgekeurd (B1).

## 1. Productkompas-toets

1. **Principes:** 2 (rust boven volledigheid: wat nu relevant is), 3 (één keer vertellen: verschuift het vertrek, dan
   schuift alles mee), 1 (meer gemak dan gedoe: er komt een keuze bij, maar met een goede standaard hoeft niemand
   iets te kiezen) en 6 (aandacht: geen nieuwe melding of badge).
2. **Werk weg?** Ja. Je hoeft voorbereidingen niet meer zelf een "nep-datum" te geven om ze uit beeld te houden. En je
   hoeft niet steeds over taken heen te lezen die pas over maanden spelen.
3. **Hoort het bij het huishouden?** Ja: organiseren en onthouden.
4. **Kan het eenvoudiger?** Het eenvoudigste is één vaste regel zonder keuze (§8, B6). Jij vroeg om een standaard per
   vakantie en een afwijking per taak. Daarom blijft de afwijking per taak verborgen achter het taakvenster, en zie
   je de standaard alleen in de vakantie zelf.
5. **Aandacht, controle, privacy:** de taak verdwijnt nooit helemaal, want in de vakantie staat ze altijd. Elke
   keuze is met één tik terug te draaien. Privacy verandert niet (K4).
6. **Bewijs:** het probleem komt uit dagelijks gebruik. De standaard (twee weken) is een hypothese voor de bèta.
7. **Ultieme toets:** het huishouden hoeft minder te onthouden en minder weg te filteren. Ja.

**Gates:** dit raakt het takendomein en het domein Vakanties. Voor de kleine migratie geldt gate 9 voor die
uitbreidingen: kolomrechten, huishoudgrens en tegenproeven (§6.4). Een migratie, commit of uitrol doe ik alleen
na jouw afzonderlijke akkoord.

**R4b (voorstel van de besluittekst):** een voorbereiding zonder eigen datum staat altijd bij de vakantie. In de
Agenda (Zonder datum) en op het Overzicht verschijnt ze vanaf een moment dat je per vakantie kiest. Per taak kun je
daarvan afwijken. Dat moment wordt berekend uit de vertrekdatum en schuift mee. Na de laatste dag van de vakantie
staat een voorbereiding zonder datum standaard niet meer in de algemene takenlijsten; bij de vakantie blijft ze
beschikbaar. Een voorbereiding met een eigen datum staat gewoon op die datum. Verbergen is geen afscherming: de taak
blijft voor het hele huishouden leesbaar. Welke soorten taken iemand in zijn lijsten ziet, kan later een persoonlijke
instelling worden (besluit 20); het moment waarop een vakantietaak actueel wordt, blijft gedeeld.

## 2. De werking in één tabel

| Situatie | Bij de vakantie | Agenda (Dag, Week, Maand) | Agenda → Taken / Zonder datum | Overzicht |
| --- | --- | --- | --- | --- |
| Taak **met eigen datum** | altijd | op die dag (zoals nu) | in Te laat, Vandaag of Komende dagen (zoals nu) | zoals nu |
| Zonder datum, het moment is **bereikt** | altijd | — | in Zonder datum, met het vakantielabel | groep "zonder datum" (binnen de 5) |
| Zonder datum, het moment is **nog niet bereikt** | altijd, met "in Agenda vanaf 28 jun" | — | niet | niet |
| Zonder datum, **alleen bij de vakantie** | altijd, met "alleen hier" | — | niet | niet |
| Vakantie **zonder vertrekdatum**, relatieve keuze | altijd, met "zodra er een vertrekdatum is" | — | niet | niet |
| Zonder datum, de vakantie is **afgelopen** (laatste dag vóór vandaag; B8) | altijd | — | niet | niet |
| Vakantie **verwijderd** (of onbekend op dit toestel) | — | — | ja, zoals een gewone taak | ja |

"Afgelopen" gebruikt dezelfde regel als de rest van de app (`fase()`/`laatsteDag()`: de terugdatum, of zonder
terugdatum vertrek + 13). Afgevinkte én open taken vallen eronder; een taak met een eigen datum nooit.

Wat niet verandert:
- de kaart "✈ Frankrijk · over 9 dagen · 3 voorbereidingen open" op het Overzicht (vanaf 14 dagen vóór vertrek). Die
  telt **alle** open voorbereidingen, ook de verborgen. Zo is de kaart de rustige ingang naar wat nog alleen bij de
  vakantie staat;
- het afvinken: één taak met één vinkje, overal;
- de dubbelcontrole in de + (`SnelInvoer`) en de meedenker kijken naar alle taken, ook naar de verborgen. Zo voorkom
  je dat dezelfde taak twee keer wordt aangemaakt;
- het gezinsfilter en het filter "Ik" (besluit 20) werken los hiervan, zoals nu.

## 3. UX-voorstel

### 3.1 De keuzes en hun teksten

| Code (database) | Knop | Regel bij een taak in de vakantie |
| --- | --- | --- |
| `immediately` | Direct | — (geen label, zoals nu) |
| `month` | 1 maand ervoor | in Agenda vanaf 12 jun |
| `two_weeks` | 2 weken ervoor | in Agenda vanaf 28 jun |
| `week` | 1 week ervoor | in Agenda vanaf 5 jul |
| `day` | 1 dag ervoor | in Agenda vanaf 11 jul |
| `departure` | Op de vertrekdag | in Agenda op 12 jul |
| `trip_only` | Alleen bij de vakantie | alleen hier |

Met **Agenda** bedoelen we hier ook het Overzicht. Dat in elke tekst herhalen maakt het onrustig. De uitleg staat één
keer in het keuzepaneel: "Taken zonder datum verschijnen dan in de Agenda en op het Overzicht."

### 3.2 De standaard per vakantie: in het blok Voorbereidingen

Het moment hoort bij de voorbereidingen, dus het staat daar, en niet in het venster "Vakantie aanpassen". Daar
staan naam, datums en bestemming, en dat venster moet kort blijven. Het blok krijgt één stille regel, alleen
zichtbaar als het blok open is. Tik je erop, dan opent een klein paneel met knoppen, net als het paneel "Vakantie" in
het taakvenster.

```
‹ Vakanties                         ⋯
Frankrijk
12–26 jul · Ardèche
Nog 229 dagen
┌──────────┬──────────┬──────────┐
│ Regelen  │ Inpakken │ Notities │
└──────────┴──────────┴──────────┘
Voorbereidingen          1 van 4 klaar ˄
▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
In Agenda: 2 weken ervoor            ›   ← één stille regel
┌──────────────────────────────┬───┐
│ Voorbereiding toevoegen…     │ + │
└──────────────────────────────┴───┘
○ Paspoort Loïs verlengen
  15 mrt                                 ← eigen datum: staat op 15 mrt in de Agenda
○ Huisdieroppas regelen
  in Agenda vanaf 28 jun
○ Auto laten nakijken
  in Agenda vanaf 5 jul       (1 week)   ← afwijking per taak
○ Reisverzekering checken
  alleen hier
▸ 1 afgerond
```

Na een tik op "In Agenda: 2 weken ervoor":

```
In Agenda en op het Overzicht
Taken zonder datum verschijnen daar vanaf:
[ Direct ] [ 1 maand ] [■ 2 weken ■] [ 1 week ]
[ 1 dag ] [ Op de vertrekdag ] [ Alleen bij de vakantie ]
Datum gekozen? Dan staat de taak op die dag.
```

- **Alles tegelijk aanpassen (B3).** De standaard is één veld op de vakantie; alle voorbereidingen die de standaard
  volgen, gaan dus met één tik tegelijk mee. Dat is ook de weg voor bestaande vakanties die op "Direct" staan. De
  melding zegt het één keer: "3 voorbereidingen verschijnen vanaf 28 jun in de Agenda", met **Ongedaan maken** (één
  schrijfactie op de vakantie, dus ook één terug).
- Hebben taken een eigen afwijking, dan toont het paneel daaronder één stille regel: "2 voorbereidingen hebben een
  eigen keuze · Ook op de standaard zetten". Dat maakt die afwijkingen leeg (een schrijfactie per taak, met de
  bestaande versiecontrole; een conflict laat die taak ongemoeid en meldt dat). Zonder afwijkingen staat de regel er
  niet.
- Een vakantie **zonder vertrekdatum** toont: "In Agenda: 2 weken ervoor (zodra er een vertrekdatum is)".
- De lege tekst wordt "Wat moet er vóór vertrek gebeuren? Het verschijnt twee weken vóór vertrek ook in de Agenda."
  De termijn volgt de keuze.
- Bij het toevoegen zegt de melding waar de taak heen gaat: "Huisdieroppas regelen staat bij de voorbereidingen ·
  in de Agenda vanaf 28 jun". Zo denkt niemand dat de taak kwijt is.
- Het venster "Nieuwe vakantie" krijgt **geen** extra veld. Een nieuwe vakantie begint met de standaard (B2).

### 3.3 De afwijking per taak: in het taakvenster

In `DetailVenster` komt een rij direct onder de rij "Vakantie", maar **alleen** als de taak bij een vakantie hoort
en geen eigen datum heeft. Met een datum is de keuze niet van toepassing, dus dan staat de rij er niet.

```
Huisdieroppas regelen               ✕
─────────────────────────────────────
Wanneer        Geen datum           ›
Wie            Iedereen             ›
Vakantie       Frankrijk            ›
In Agenda      Zoals de vakantie    ›   ← nieuw
               (vanaf 28 jun)
─────────────────────────────────────
[ Zoals de vakantie ] [ Direct ] [ 1 maand ]
[ 2 weken ] [ 1 week ] [ 1 dag ]
[ Op de vertrekdag ] [ Alleen bij de vakantie ]
```

- "Zoals de vakantie" is de standaard. Dan staat er in de database niets (`null`), en de taak volgt de vakantie.
- Koppel je de taak los van de vakantie ("Geen"), dan maakt de app de afwijking leeg.
- Geef je de taak een datum, dan blijft een eerdere afwijking bewaard. Haal je de datum weer weg, dan geldt die
  afwijking weer. Zo gaat er geen keuze stil verloren.
- Bij een nieuwe taak via de + met een vakantie (`ItemVenster`, `SnelInvoer`) komt er geen extra keuze. Die taak volgt
  de vakantie. Afwijken kan daarna in het taakvenster.

### 3.4 Wat er in de Agenda en op het Overzicht verandert

- **Agenda → Taken en "Zonder datum":** een voorbereiding verschijnt pas vanaf haar moment, met het bekende kleine
  vakantielabel. Er komt geen extra groep en geen telregel "nog 4 verborgen". Dat zou weer aandacht vragen, en
  de vakantie zelf toont ze al.
- **Na de vakantie (B8):** voorbereidingen zonder datum uit een afgelopen vakantie verdwijnen uit Zonder datum (ook
  onder "Afgerond zonder datum") en van het Overzicht. In de vakantie zelf (onder Eerder in Vakanties) blijven ze
  staan, open en afgerond. Taken met een eigen datum houden hun gewone werking, ook "Te laat".
- **Dag, Week en Maand:** geen verandering. Daar staan alleen taken met een datum, en die houden hun datum.
- **Overzicht:** dezelfde regel, via `taakGroep()`. Een taak die nog niet zichtbaar is, valt buiten de groepen, zoals een
  taak uit een plan zonder datum. De maxima en de volgorde van besluit 19 blijven gelijk.
- **Woordkeuze:** "In Agenda" en "alleen hier", nooit "Zichtbaar", "privé" of een slotje. "Zichtbaar" gebruikt het
  taakvenster al voor privé-afspraken (K4).

## 4. Technisch voorstel

### 4.1 Datamodel: berekend, geen opgeslagen kopiedatum

Er komen twee kolommen bij. Er wordt geen datum gekopieerd.

| Tabel | Kolom | Type | Betekenis |
| --- | --- | --- | --- |
| `trips` | `task_visibility` | `text not null`, standaard `'two_weeks'` | De standaard voor de voorbereidingen van deze vakantie. |
| `tasks` | `trip_visibility` | `text null` | De afwijking per taak. `null` betekent: volg de vakantie. |

- Beide kolommen hebben een check op de zeven codes uit §3.1. Bij `tasks` mag de waarde ook `null` zijn.
- Zichtbaar vanaf = vertrek min de termijn. Dat wordt elke keer opnieuw berekend. Verschuift het vertrek, dan
  verschuift alles mee, zonder dat er een taakrij wordt geschreven.
- Waarom codes en geen getal (`dagen_voor_vertrek`)? Een getal kan "direct" en "alleen bij de vakantie" niet goed
  uitdrukken: daar zijn speciale waarden voor nodig, en die zijn foutgevoelig. "1 maand" is ook geen vast aantal
  dagen. De codes komen één op één overeen met de knoppen.
- Er komt bewust **geen** check `trip_visibility is null or trip_id is not null`. Bij het hard verwijderen van een
  huishouden zet `on delete set null (trip_id)` de vakantie op leeg. Zo'n check zou dat breken. De app maakt de
  afwijking leeg bij het loskoppelen, en negeert haar zonder vakantie.
- Niet op `account_preferences` (K3). Niet in `event_details`: dit gaat over taken, niet over afspraken.

### 4.2 Migratie, met de standaard voor bestaande gegevens

Er komt één kleine migratie die alleen iets toevoegt. Het nummer kies ik pas bij de bouw: na P2
(`20261125120000_besloten_beta_registratie`) en na de categoriemigratie van P7, die eerst komt (§7). De schets:

```sql
-- Bestaande vakanties: 'immediately' (precies het gedrag van nu). Nieuwe vakanties: 'two_weeks'.
alter table public.trips add column task_visibility text not null default 'immediately'
  check (task_visibility in ('immediately','month','two_weeks','week','day','departure','trip_only'));
alter table public.trips alter column task_visibility set default 'two_weeks';

alter table public.tasks add column trip_visibility text
  check (trip_visibility is null or trip_visibility in ('immediately','month','two_weeks','week','day','departure','trip_only'));

grant insert (task_visibility), update (task_visibility) on public.trips to authenticated;
grant insert (trip_visibility), update (trip_visibility) on public.tasks to authenticated;
```

**De standaard voor bestaande vakanties is `immediately` ("Direct"). Waarom:**
- Na de migratie ziet niemand iets veranderen. Er verdwijnt geen taak uit de Agenda of van het Overzicht zonder dat
  iemand daarvoor koos. Dat past bij "Fouten moeten goedkoop zijn" en "Bestaande data gaat nooit verloren" (ook in
  wat je ziet).
- Het is precies het huidige gedrag. Een rollback van de app (zonder de nieuwe weergave) geeft dus hetzelfde beeld.
- Wil je het voor een bestaande vakantie anders, dan kies je met één tik "2 weken ervoor" in het blok Voorbereidingen.
  Dat is één keuze per vakantie, en er zijn er op staging maar een paar.
- `add column … default <constante>` vult de bestaande rijen zonder een tabel te herschrijven. Daarna geldt de tweede
  standaard alleen voor nieuwe rijen.

**De standaard voor nieuwe vakanties is `two_weeks`.** Dat valt samen met de vakantiekaart op het Overzicht, die
ook 14 dagen vóór vertrek verschijnt. Kaart en taken komen dan tegelijk in beeld (B2).

Bestaande taken: `trip_visibility` blijft `null`, dus ze volgen hun vakantie. Er is geen datamigratie. Titels, datums,
vinkjes, id's en versies blijven onaangeroerd.

### 4.3 De rekenregel (app): twee lagen

Gedeelde relevantie en persoonlijke weergave blijven gescheiden (K5). P7c bouwt laag 1 volledig en laag 2 alleen als
vaste standaard in de code.

**Laag 1: gedeelde relevantie (P7c).** Een pure functie in `lib/vakantie.ts`, naast `laatsteDag` en `fase`. Ze zegt
niets over tonen of verbergen, alleen in welke *soort* een taak valt. Die uitkomst is voor iedereen in het huishouden
gelijk, want ze hangt alleen af van gedeelde gegevens (taak, vakantie) en `vandaag`.

```ts
export type TaakMoment = 'direct' | 'maand' | 'twee-weken' | 'week' | 'dag' | 'vertrek' | 'alleen-vakantie';

/** Waar een taak voor de algemene takenlijsten bij hoort. Dezelfde uitkomst voor elk lid. */
export type TaakSoort =
  | 'met-datum'            // eigen datum: altijd op die dag (niet personaliseerbaar in deze reeks)
  | 'zonder-datum'         // gewone taak zonder datum
  | 'plan-zonder-datum'    // taak uit een plan, zonder datum
  | 'vakantie-actueel'     // vakantietaak zonder datum, moment bereikt, vakantie niet afgelopen
  | 'vakantie-toekomst'    // vakantietaak zonder datum, moment nog niet bereikt (of alleen-vakantie, of geen vertrek)
  | 'vakantie-afgelopen';  // vakantietaak zonder datum, vakantie afgelopen (B8)

/** Vanaf welke dag is een vakantietaak zonder datum actueel? 'altijd' | Datum | null (nooit vanzelf). */
export function actueelVanaf(m: TaakMoment, v: Vakantie): Datum | 'altijd' | null {
  if (m === 'direct') return 'altijd';
  if (m === 'alleen-vakantie' || !v.vertrek) return null;       // zonder vertrek: wachten op een datum (B4)
  return m === 'maand' ? minMaand(v.vertrek)                    // kalendermaand, 31 mrt → 28/29 feb
    : plusDagen(v.vertrek, -({ 'twee-weken': 14, week: 7, dag: 1, vertrek: 0 } as const)[m]);
}

export function taakSoort(t: Taak, vakanties: Vakantie[], vandaag: Datum): TaakSoort {
  if (t.datum) return 'met-datum';
  if (t.planId) return 'plan-zonder-datum';
  const v = t.vakantieId ? vakanties.find(x => x.id === t.vakantieId) : undefined;
  if (!v) return 'zonder-datum';                                // geen vakantie, of verwijderd/onbekend: nooit wegstoppen
  if (fase(v, vandaag) === 'eerder') return 'vakantie-afgelopen';
  const z = actueelVanaf(t.inAgenda ?? v.takenInAgenda ?? 'direct', v);
  return z === 'altijd' || (z !== null && z <= vandaag) ? 'vakantie-actueel' : 'vakantie-toekomst';
}
```

**Laag 2: weergave (in P7c alleen de standaard).** Welke soorten in de algemene lijsten staan, is een weergavebeleid
per scherm. P7c legt het vast als constante, zonder nieuwe instelling:

```ts
export type TaakWeergave = Record<Exclude<TaakSoort, 'met-datum'>, boolean>;

/** Het gedrag van P7c, voor iedereen gelijk. Later de standaard van persoonlijke instellingen (§4.7). */
export const TAAKWEERGAVE_STANDAARD = {
  agenda:    { 'zonder-datum': true, 'plan-zonder-datum': true,  'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false },
  overzicht: { 'zonder-datum': true, 'plan-zonder-datum': false, 'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false },
} as const satisfies Record<'agenda' | 'overzicht', TaakWeergave>;

export const toonInLijst = (s: TaakSoort, w: TaakWeergave) => s === 'met-datum' || w[s];
```

- `plan-zonder-datum` in de Agenda blijft de bestaande inklapbare groep "Taken uit plannen" (besluit 18); op het
  Overzicht staat ze niet (besluit 19). P7c verandert dat niet, maar zet het wel in dezelfde tabel, zodat een latere
  instelling het op één plek kan omzetten.
- De regel wordt op twee plekken toegepast: `takenZonderDatum(items, vakanties, vandaag, weergave)` (voor
  `ZonderDatum.tsx` en `TakenWeergave.zonderOpen` in `Agenda.tsx`) en `taakGroep()` in `lib/vandaag.ts` (geeft `null`
  als `toonInLijst` onwaar is). Daardoor telt `takenOverzicht` een verborgen taak niet mee, ook niet in de telregel.
  De weergave komt als parameter binnen met de standaard als terugval; de schermen geven nu altijd de standaard mee.
- **Niet** toegepast in `Vakanties.tsx` (daar staat alles, ook na afloop), `VakantieKaart` (telt alles), `meedenker`,
  `SnelInvoer` (dubbelcontrole) en `Spullen.tsx`. Taken met een datum zijn altijd `met-datum`, dus `takenOp`,
  `kalender.ts` en de weekweergave veranderen niet.
- `vandaag` komt al uit de context; het moment en "afgelopen" schuiven mee met de datum, zonder seintje.

Typen: `Vakantie.takenInAgenda?: TaakMoment` en `Taak.inAgenda?: TaakMoment | null`. Ontbreekt het veld, dan is het
niet gewijzigd en blijft de bestaande waarde staan (hetzelfde patroon als `vakantieId`, `spulId` en `planId`). De
omzetting tussen de Engelse code en de Nederlandse naam staat op één plek (`lib/lokaal/omzetten.ts`).

### 4.4 De sync

`thuisplanner-sync.js` rekent hier **niets** uit. Ze vervoert alleen de velden. Zo is er maar één rekenregel en
kunnen app en sync het nooit oneens zijn. Zichtbaarheid is weergave. Ze bepaalt niet wat er opgehaald wordt: alle
taken blijven op het toestel, zoals nu.

- `VELDEN_VAKANTIE` krijgt `task_visibility`, en `VELDEN_TAAK` krijgt `trip_visibility`.
- `vakantieToevoegen` stuurt `task_visibility` alleen mee als het veld gezet is. Anders geldt de standaard van de
  database.
- `vakantieBijwerken` en `taakBijwerken` sturen al alleen de gewijzigde velden (`bijwerkenMetVersie`). Een oude client
  overschrijft de nieuwe kolommen dus nooit.
- De optimistische weergave en het terugdraaien werken via het bestaande patroon (`vervang` met `...velden`). Het
  wijzigen van de standaard is één schrijfactie op de vakantie, niet één per taak.
- `inhoudNietBewaard` (P1): de keuze is geen inhoud. Ze mag in de wachtrij blijven, net als `start_date`.
- `thuisplanner-sync.d.ts` en de demo (`lib/store.ts`, `data/demo.ts`) krijgen dezelfde velden. Demo en echt
  gedragen zich dan hetzelfde.

**Volgorde bij de uitrol:** eerst de migratie, daarna de app. De huidige app vraagt vaste kolommen op en kent de
nieuwe niet. Hij blijft dus gewoon werken, en een nieuwe vakantie krijgt de standaard van de database. Andersom zou
het mis gaan: een nieuwe app vraagt dan een kolom op die nog niet bestaat. Een schakelaar zoals `VITE_PLANNEN` is
daarom niet nodig, zolang deze volgorde vastligt in de uitrolstappen.

### 4.5 Vakanties zonder vertrekdatum

- `immediately` en `trip_only` werken zonder datum gewoon.
- Een relatieve keuze (`month` tot en met `departure`) wacht tot er een vertrekdatum is. Tot die tijd staat de taak
  alleen bij de vakantie, met de regel "zodra er een vertrekdatum is". Vul je een vertrekdatum in, dan rekent de app
  meteen en staat de taak er, zonder extra schrijfactie.
- Waarom niet "direct" zonder datum? Een vakantie zonder datum ligt meestal ver weg, en daar gaat jouw klacht juist
  over. Het risico dat iets vergeten wordt is klein: de taak staat in de vakantie, en zonder datum is er ook geen
  vertrek om te missen (B4).

### 4.6 RLS, privacy, export en realtime

- **RLS:** de policies blijven gelijk. Het gaat om twee kolommen op tabellen die al per huishouden zijn
  afgeschermd (`household_id in (select private.my_household_ids())`). Alleen de kolomrechten groeien, op dezelfde
  manier als bij `trip_id`, `possession_id` en `plan_id`. `private.guard_content()` verhoogt de versie bij elke
  wijziging, en dat geldt automatisch ook voor de nieuwe kolommen.
- **Privacy:** er verandert niets aan wie wat mag lezen. Een "verborgen" taak is voor elk actief lid via de API
  leesbaar, net als nu. Dat staat expliciet in R4b en in een tegenproef (§6.4). Taken van spullen (privacyherstel
  `20261029130000`) en plannen houden hun eigen regels. Een taak hoort bij hoogstens één vakantie of plan.
- **Export:** `staging/export.mjs` leest alle kolommen van elke tabel. `avg-export.sql` (P4) gebruikt
  `to_jsonb(t)` en `to_jsonb(v)`. De nieuwe kolommen gaan dus vanzelf mee, zonder codewijziging. Dat leg ik vast in
  een test. Bij `staging/verbinding-controle.mjs` (`SCHEMA_PER_STAND`), `verbinding.ps1` (`$VerwachtAantal`),
  `tests/integratie/nacontrole.test.mjs` en `docs/thuisplanner-migratievolgorde.md` moet de nieuwe stand erbij. Dat
  bewaakt `tests/statisch.js` al.
- **Realtime:** de seintjes (`{t, id, v, op}`) dragen geen inhoud en veranderen niet. Wijzigt iemand het vertrek of
  de standaard, dan geeft `trips` een seintje. De andere telefoon haalt de vakantie op en rekent opnieuw. Wijzigt
  iemand een afwijking, dan geeft `tasks` een seintje. Dat het moment bereikt wordt, is geen wijziging in de data:
  elke telefoon rekent dat zelf uit met `vandaag`.
- **Meldingen (besluit 16, P1):** taken zonder datum krijgen geen herinnering, dus hier verandert niets. Moet de
  server later ooit zelf rekenen, dan komt er een SQL-spiegel van `taakSoort` met dezelfde testtabel. Dat is
  nu niet nodig.

### 4.7 Ruimte voor persoonlijke weergave later (niet in P7c)

Personalisatie wordt een steeds belangrijker uitgangspunt (K5). Later kan iemand per account kiezen welke taken hij
in zijn lijsten ziet. P7c bouwt die instellingen **niet**, maar belemmert ze ook niet:

| Toekomstige persoonlijke instelling | Soort uit laag 1 | P7c-standaard (Agenda / Overzicht) |
| --- | --- | --- |
| Gewone taken zonder datum | `zonder-datum` | tonen / tonen |
| Actuele vakantietaken | `vakantie-actueel` | tonen / tonen |
| Toekomstige vakantietaken | `vakantie-toekomst` | niet / niet |
| Ongedateerde taken uit plannen | `plan-zonder-datum` | tonen (in "Taken uit plannen") / niet |
| Taken uit afgelopen vakanties | `vakantie-afgelopen` | niet / niet |

Waarom dit de uitbreiding open houdt:
- **Gedeeld en persoonlijk zijn gescheiden.** Wanneer een vakantietaak actueel wordt, staat op `trips`/`tasks` en is
  voor iedereen gelijk. Of iemand actuele of toekomstige vakantietaken wíl zien, wordt later een sleutel in
  `account_preferences` (besluit 20). Een persoonlijke voorkeur verandert dus nooit wat een ander ziet, en een
  gedeelde keuze overschrijft nooit iemands voorkeur.
- **Eén ingang.** Alle schermen gaan via `taakSoort` + `toonInLijst` met een `TaakWeergave`. Een latere instelling
  vervangt alleen de standaard door `voorkeuren.takenWeergave` (zelfde vorm), zonder de rekenregel of de schermen
  opnieuw te bouwen.
- **Geen sleutels vooruit.** P7c voegt niets toe aan `SLEUTELS` in `lib/voorkeuren.ts` of aan
  `private.voorkeur_geldig`. Een onbekende sleutel is daar de standaard; nieuwe sleutels vragen later een eigen
  (kleine) migratie van die controle, met een eigen akkoord. Mogelijke namen, alleen als richting:
  `taken.zonder-datum`, `taken.vakantie-actueel`, `taken.vakantie-toekomst`, `taken.plan-zonder-datum`,
  `taken.vakantie-afgelopen`, eventueel per scherm.
- **De woorden passen al.** "In Agenda" bij de vakantie zegt wanneer een taak actueel wordt, niet wie haar ziet. Komt
  er een persoonlijke instelling, dan staat die onder Instellingen, niet bij de vakantie.
- **Vangnet voor later:** een persoonlijke instelling mag nooit een taak met een eigen datum verbergen, en de vakantie
  zelf toont altijd alles. Zo raakt niemand een taak echt kwijt. `met-datum` zit daarom bewust niet in `TaakWeergave`.

## 5. Bestanden (bij de bouw, ter indicatie)

`supabase/migrations/2026112xxxxxxx_vakantietaken_zichtbaarheid.sql`, `supabase/tests/` (nieuwe KG-tests),
`sync/thuisplanner-sync.js` en `.d.ts`, `app/src/lib/types.ts`, `lib/vakantie.ts`, `lib/vandaag.ts`,
`lib/lokaal/omzetten.ts`, `lib/store.ts`, `data/demo.ts`, `components/ZonderDatum.tsx`, `screens/Agenda.tsx`
(TakenWeergave), `screens/Vakanties.tsx` (regel en paneel), `components/DetailVenster.tsx` (rij en paneel),
`tests/`, `e2e/`, de staging-controlebestanden uit §4.6, en `docs/thuisplanner-vakanties.md` (R4b, §6.1).

## 6. Testplan

### 6.1 Unit (de rekenregel)
- Een tabel met elke code × vertrek over 40, 30, 15, 14, 13, 8, 7, 2, 1 en 0 dagen, en ook tijdens en na de vakantie.
- Een eigen datum wint altijd, ook bij `alleen-vakantie`. Afwijking `null` volgt de vakantie, en een afwijking wint
  van de vakantie.
- Geen vertrekdatum: `direct` toont, relatief en `alleen-vakantie` tonen niet. Een vakantie verwijderd of onbekend:
  de taak toont altijd.
- "1 maand" telt in kalendermaanden: 31 maart → 28 of 29 februari, 31 mei → 30 april, en een jaarovergang
  (15 januari → 15 december).
- Een verschuiving van het vertrek verschuift het moment, zonder iets aan de taak te wijzigen.
- **Afgelopen (B8):** zonder datum, de dag na de terugdatum → `vakantie-afgelopen`; op de terugdatum zelf nog niet.
  Zonder terugdatum: vertrek + 13 is de laatste dag. Met een eigen datum (ook te laat): altijd `met-datum`.
- **Twee lagen:** `taakSoort` geeft voor elk lid dezelfde uitkomst (geen account of voorkeur als invoer). `toonInLijst`
  met een andere `TaakWeergave` verandert alleen het tonen, nooit de soort; `met-datum` is met geen enkele weergave te
  verbergen.
- `takenZonderDatum`, `taakGroep` en `takenOverzicht`: de bestaande tests van besluit 19 blijven ongewijzigd groen. Daarbij
  komt een test dat een verborgen vakantietaak geen plek in de 5 inneemt en niet in de telregel staat. Plan-taken zonder
  datum gedragen zich precies als nu (Agenda: "Taken uit plannen"; Overzicht: niet).
- **Alles tegelijk (B3):** de standaard van een vakantie wijzigen verandert de soort van alle volgende taken, en laat
  taken met een eigen afwijking ongemoeid. "Ook op de standaard zetten" maakt alleen afwijkingen van deze vakantie leeg.

### 6.2 Sync en lokaal
- De velden gaan mee bij ophalen, toevoegen en bijwerken. Een patch zonder het veld laat de bestaande waarde staan.
  Optimistisch tonen en terugdraaien bij een conflict werken.
- Een rij van vóór de migratie (zonder het veld) geeft in de app "direct". Een rondgang via `omzetten.ts` laat de
  waarde gelijk.

### 6.3 Database (gate 9 voor deze uitbreidingen, nieuwe KG-T-nummers)
- Na de migratie op een kopie van de laatste export: elke bestaande vakantie staat op `immediately`, elke taak op
  `null`, en het aantal rijen en de versies zijn gelijk. Een nieuwe vakantie krijgt `two_weeks`.
- De check weigert een onbekende code, op beide tabellen.
- Kolomrechten: een lid wijzigt beide velden. Een lid van een ander huishouden, `anon` en een uitgeschreven lid
  kunnen dat niet. Daarbij een tegenproef zonder het nieuwe grant: die moet gevangen worden.
- Een insert van een oude client zonder de kolommen werkt en krijgt de standaard. Een update van alleen `title` laat
  `trip_visibility` ongemoeid.
- **Tegenproef privacy:** een taak met `trip_only` is voor elk actief lid leesbaar, via de API en in de export.
  Verbergen belooft dus geen afscherming.
- De seintjes zijn ongewijzigd (KG-T27, KG-T83 blijven groen).

### 6.3a Oude app tegen de nieuwe database (B6, expliciet)

De app van `thuisplanner-staging` (`4288909`, zonder P7c) draait na de migratie een tijdje tegen de nieuwe database:
tijdens de uitrol, op een telefoon die nog niet herladen is, en bij een rollback van alleen de app. Dat wordt
aangetoond, niet aangenomen:
- **Sync-niveau (integratietest tegen de lokale stack met de migratie):** de sync-module van `4288909` (uit git, niet
  aangepast) haalt op, voegt een vakantie en een taak toe, wijzigt titel, datum, vertrek, vakantiekoppeling, en vinkt af
  en weer open. Alles slaagt; de nieuwe vakantie krijgt `two_weeks`; `task_visibility` en `trip_visibility` van
  bestaande rijen blijven na elke oude schrijfactie onveranderd. Ook de versiecontrole (conflict bij een oude versie)
  werkt zoals voorheen.
- **Gemengd gebruik:** de nieuwe app zet een afwijking en een standaard; daarna wijzigt de oude app dezelfde taak en
  vakantie (titel, datum). De keuzes van de nieuwe app staan er nog.
- **App-niveau (e2e):** de build van `4288909` tegen de gemigreerde lokale database toont alle taken zoals vóór de
  migratie (het oude gedrag), zonder foutmelding of console-fouten.
- **Andersom (nieuwe app, oude database) wordt niet ondersteund** en is daarom vastgelegd als uitrolvolgorde: eerst de
  migratie, dan de app. De test bevestigt dat de nieuwe app op een database zonder de kolommen een duidelijke fout
  geeft (geen stille verkeerde weergave), zodat een verkeerde volgorde direct opvalt.
- Dezelfde controles op de generale repetitie (kopie van de laatste export) vóór staging.

### 6.4 End-to-end (demo en lokaal)
- Vakanties over drie maanden, voorbereiding zonder datum: die staat in de vakantie met "in Agenda vanaf …". Ze
  staat niet in Agenda → Taken en niet op het Overzicht.
- Vertrek verplaatsen naar over tien dagen: de taak staat in Zonder datum en op het Overzicht.
- Per taak "Direct": de taak verschijnt meteen. "Zoals de vakantie": ze verdwijnt weer.
- De taak een datum geven: ze staat op die dag. Datum weghalen: de afwijking geldt weer.
- De vakantie verwijderen: de taak verschijnt als gewone taak. Ongedaan maken: ze is weer verborgen.
- Een afgelopen vakantie: haar voorbereiding zonder datum staat niet in Zonder datum en niet op het Overzicht, wel bij de
  vakantie onder Eerder. Een voorbereiding met een datum in het verleden staat gewoon bij Te laat.
- Bestaande vakantie op "Direct" → "2 weken": alle volgende taken verdwijnen tegelijk uit de Agenda; Ongedaan maken zet ze
  terug. "Ook op de standaard zetten" neemt de afwijkingen mee.
- Op 320 px breed passen alle zeven knoppen, met de bestaande doorloop naar een volgende regel en knoppen van minstens
  44 px.

### 6.5 Staging
- `verbinding.ps1`: de dry-run toont alleen deze migratie als nieuw, gevolgd door de nacontrole. Daarvoor een
  generale repetitie op een kopie van de laatste export.
- Twee telefoons (Bas en Sanne): Bas verandert het vertrek of de standaard, en bij Sanne verschuift het beeld na het
  seintje.

## 7. Bouwtijd en plek in P7 en de roadmap

- **Schatting: ± 4 tot 4,5 werkdagen** (was 3–3,5; erbij: B3 "alles tegelijk", B8, de twee lagen en de compatibiliteitstests van §6.3a, samen ± 1 dag). Migratie en databasetests ± 0,5–1, sync, types, lokaal en demo ± 0,5,
  rekenregel en selectors met unittests ± 0,5, UI (regel, paneel, taakrij, teksten) ± 1, en e2e, staging-controles en
  documentatie ± 0,5–1. Review en CI komen daar nog bij.
- **Plek:** als onderdeel **P7c** binnen P7 (Vakantie en paklijsten), na de stappen voor de categorieën.
  - Net als de rest van P7 **mag dit de start van de besloten bèta niet vertragen** (roadmap, besluit 25 november).
    Het is een gebruiksverbetering. Eerst gaat het naar Bas en Sanne op staging, en past het niet vóór 14 december,
    dan komt het als update tijdens de bèta.
  - **Migratievolgorde:** P2 (`20261125120000`) eerst, dan de categoriemigratie van P7, dan deze. Elk krijgt een eigen
    versie en een eigen akkoord (B5).
  - **Bestanden:** de categorieën van P7 raken vooral `Pakitem`, de paklijstschermen en `lib/categorie.ts`. P7c raakt
    `Taak`, `Vakantie`, `lib/vandaag.ts`, `ZonderDatum` en `DetailVenster`. Ze raken elkaar alleen in
    `Vakanties.tsx`, `types.ts` en de sync. P7c wordt (akkoord Bas, 25 november) nu lokaal gebouwd in een eigen
    worktree, terwijl de rest parallel doorloopt. Wie als tweede merget, werkt bij op de eerste; het migratienummer
    wordt pas bij de merge definitief gekozen (na de laatste die dan in de repository staat).
  - **P8 (taakstatus T2)** voegt later `waiting_since`, `notes` en `follow_up_on` toe aan `tasks`, en een opvolgdatum
    die terugkomt op het Overzicht. Dat staat los van dit voorstel. Een vakantietaak met een opvolgdatum gedraagt zich
    zoals een taak met een datum. Dat leg ik vast bij T2, en het migratienummer van T2 komt na deze migratie.
  - **Stap 10 (Sanne op staging)** wordt niet geraakt: er staat niets op staging zonder jouw akkoord.

## 8. Besluiten van Bas (25 november 2026)

| # | Vraag | Besluit |
| --- | --- | --- |
| B1 | R4b (§1) als aanvulling op R4/§6.1 van het vakantieontwerp | **Akkoord.** |
| B2 | Standaard voor nieuwe vakanties | **2 weken**, gelijk met de vakantiekaart. |
| B3 | Standaard voor bestaande vakanties | **Direct**, met de aanvulling: alle taken die de vakantiestandaard volgen, zijn eenvoudig tegelijk aan te passen (§3.2: één keuze op de vakantie, plus "Ook op de standaard zetten" voor afwijkingen). |
| B4 | Relatieve keuze zonder vertrekdatum | **Wachten**, met "zodra er een vertrekdatum is". |
| B5 | Eigen migratie | **Akkoord.** |
| B6 | Geen tussenstap zonder migratie | **Akkoord**, met de aanvulling: de compatibiliteit tussen de oude app en de nieuwe database wordt expliciet getest (§6.3a). |
| B7 | Plek van de standaard | **Blok Voorbereidingen.** |
| B8 | Afgelopen vakanties | **Aangepast:** voorbereidingen zonder datum uit een afgelopen vakantie staan standaard niet meer in de algemene takenlijsten; bij de vakantie blijven ze beschikbaar. Taken met een eigen datum houden hun normale werking (§2, §3.4). |
| B9 | Dit voorstel committen | **Akkoord** (op `thuisplanner-vakantietaken-zichtbaarheid`, alleen lokaal). |

**Personalisatie (nieuw uitgangspunt):** onderscheid tussen gedeelde relevantie (wanneer een vakantietaak actueel
wordt) en persoonlijke weergavevoorkeuren (welke taken iemand wil zien). De persoonlijke instellingen voor gewone
taken zonder datum, actuele en toekomstige vakantietaken, ongedateerde plan-taken en taken uit afgelopen vakanties
worden **nu niet gebouwd**; P7c houdt de weg ervoor open (§4.3, §4.7).

**Vervolg:** P7c wordt lokaal gebouwd en getest in een aparte sessie. Geen verdere commits, pushes, merges,
deployments of online migraties zonder afzonderlijk akkoord.

## 9. Bouwverslag (lokaal, 25 november 2026; niet gecommit)

P7c is gebouwd zoals §3–§4 beschrijven, alleen lokaal in de worktree `p7c-vakantietaken`. Niets is gecommit, gepusht,
gemigreerd op staging of uitgerold.

- **Migratie:** `20261127120000_vakantietaken_zichtbaarheid.sql` (**tijdelijk nummer**; het definitieve valt bij de merge,
  na P2 `20261125120000` en de categoriemigratie van P7). Bijgewerkt: `SCHEMA_PER_STAND` (geen nieuwe objecten),
  `$VerwachtAantal = 26`, `nacontrole.test.mjs` en `docs/thuisplanner-migratievolgorde.md`.
- **Database-tests:** KG-T100 (gate 9 voor deze uitbreidingen) met 6 tegenproeven. Omdat KG-T01 t/m T99 bezet zijn, accepteren
  `statisch.js` en `run.sh` nu ook driecijferige nummers; `run.sh` matcht met een woordgrens (KG-T10 ≠ KG-T100).
- **§6.3a, laatste punt (aanvulling van Bas, 28 november 2026):** kent de database iets nog niet wat de app vraagt (een
  migratie ontbreekt nog, bijvoorbeeld tijdens een uitrol), dan toont de app de melding "Thuisplanner wordt bijgewerkt.
  Probeer het later opnieuw." in plaats van alleen "Geen verbinding". Er staan dan geen lijsten; de sync blijft opnieuw
  proberen, en zodra de migratie er staat, verdwijnt de melding vanzelf. De herkenning is algemeen (een onbekende kolom,
  tabel of functie: 42703, 42P01, 42883, PGRST202/204/205), dus niet alleen voor deze migratie. Uitrolvolgorde blijft: eerst
  de migratie, dan de app.
- **Niet gedaan:** de generale repetitie op een kopie van de laatste staging-export en de controles op staging (§6.5);
  de migratie is getest op een lokale stack met bestaande, lokaal aangemaakte gegevens.

## 10. Acceptatietest 30 november 2026 en besluit van Bas

- **Bevinding (staging, Bas):** bij de herfstvakantie (15–22 oktober 2027) op "2 weken ervoor" bleven de voorbereidingen
  op het Overzicht staan.
- **Oorzaak (aangetoond met een alleen-lezende controle op staging):** de instelling was wel opgeslagen
  (`task_visibility = two_weeks`, versie 1 → 2). Alle acht voorbereidingen hebben een eigen datum (11 oktober 2027), en
  volgens §2/R4b werd een taak met datum nooit verborgen: ze stonden in de Overzicht-groep "later" en in Agenda → Taken
  bij "Komende dagen". Geen opslag- of synchronisatiefout; laptop en iPhone gebruiken dezelfde code.
- **Besluit Bas (30 november):** het gekozen moment geldt in de lijsten ook voor vakantietaken mét eigen datum, met
  vangnet. Uitwerking: de soort `vakantie-datum-later` in laag 1 (`taakSoort`): een vakantietaak met datum na de komende
  7 dagen (`VANGNET_DAGEN`) waarvan het moment nog niet bereikt is. Laag 2 toont die soort niet in de lijsten
  (`TAAKWEERGAVE_STANDAARD`), via `taakGroep` (Overzicht) en de lijst "Komende dagen" (Agenda → Taken). Te laat, vandaag
  en de komende 7 dagen staan er altijd; een afgelopen of verwijderde vakantie verandert een taak met datum niet; Dag,
  Week en Maand ongewijzigd. De rij "In Agenda" in het taakvenster staat nu ook bij een vakantietaak met datum.
- **Tekst (Bas, regiebord 30 november 14:33, letterlijk: "B) "Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek".
  Geen "Zichtbaar", K4 blijft staan."):** de regel in het blok Voorbereidingen heet nu "Vakantietaken in Agenda en
  Overzicht · <keuze>" (direct, 1 maand / 2 weken / 1 week / 1 dag vóór vertrek, op de vertrekdag, alleen bij de vakantie),
  met "(zodra er een vertrekdatum is)" als er nog geen vertrek is (`MOMENT_REGEL`, `MOMENT_REGEL_KOP`).
