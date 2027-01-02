// Herhalende taken (besluit 15): welke keren van een reeks zijn er, en hoe staat elke keer ervoor?
// Puur: geen opslag en geen sync. De regel zelf (welke datums) komt uit herhaalregel.ts; hier staat alleen
// wat taken eigen is: afvinken per keer, "alleen deze" en gemiste keren.
import { isGeldigeDatum, maandagVan, plusDagen, vanDatum, verschilInDagen } from './datum';
import { controleerRegel, datumsTussen, komtVoorOp, type Herhaalregel, type Weekdag } from './herhaalregel';
import { leesVoorkomenId, voorkomenId } from './herhaling';
import type { Datum, HerhaalTaak, Item, KeerAfwijking, Taak } from './types';

/** De schakelaar, standaard uit: alleen met VITE_HERHAALTAKEN=aan in de build (online ook met migratie 20261220120000). */
export const herhaalTakenAan = (): boolean => import.meta.env.VITE_HERHAALTAKEN === 'aan';

/** Zo lang blijft een gemiste keer hoogstens staan (keuze van Bas, 16 december); de volgende keer vervangt hem eerder. */
export const GEMIST_DAGEN = 7;

export type { KeerAfwijking } from './types';

export interface TaakReeks {
  /** De eerste keer. */
  anker: Datum;
  regel: Herhaalregel;
  afwijkingen: readonly KeerAfwijking[];
}

export interface TaakKeer {
  datum: Datum;
  staat: 'open' | 'gedaan' | 'gemist';
}

/**
 * De keren van een reeks in [van, tot], oplopend. Een open keer van vóór vandaag is gemist. Hij blijft staan tot de
 * volgende keer die niet is overgeslagen, en hoogstens GEMIST_DAGEN dagen; daarna valt hij weg. Afgevinkte keren blijven.
 * Een afwijking op een dag die niet (meer) bij de regel hoort, telt niet mee.
 */
export function kerenTussen(reeks: TaakReeks, van: Datum, tot: Datum, vandaag: Datum): TaakKeer[] {
  const staatVan = new Map(reeks.afwijkingen.map(a => [a.datum, a.staat]));
  const vervangen = (datum: Datum) =>
    datumsTussen(reeks.anker, reeks.regel, plusDagen(datum, 1), vandaag).some(d => staatVan.get(d) !== 'overgeslagen');

  const uit: TaakKeer[] = [];
  for (const datum of datumsTussen(reeks.anker, reeks.regel, van, tot)) {
    const staat = staatVan.get(datum) ?? 'open';
    if (staat === 'overgeslagen' || staat === 'losgemaakt') continue;
    if (staat === 'gedaan' || datum >= vandaag) uit.push({ datum, staat });
    else if (verschilInDagen(datum, vandaag) <= GEMIST_DAGEN && !vervangen(datum)) uit.push({ datum, staat: 'gemist' });
  }
  return uit;
}

// ---- Van een reeks naar taken voor de schermen ----
const alsReeks = (r: HerhaalTaak): TaakReeks => ({ anker: r.datum, regel: r.regel, afwijkingen: r.afwijkingen });
/** Afgevinkte keren van de afgelopen week blijven in de lijsten (zoals takenBeeld); een keer kan zelf al een week oud zijn. */
const TERUG_DAGEN = 2 * GEMIST_DAGEN;
/** Zo ver vooruit zoeken naar de eerstvolgende keer: eerst dichtbij, dan een jaar, dan jaarlijks (ook 29 februari). */
const VOORUIT_DAGEN = [62, 400, 3000];

function maakKeer(r: HerhaalTaak, k: TaakKeer): Taak {
  const a = r.afwijkingen.find(x => x.datum === k.datum);
  const klaar = k.staat === 'gedaan';
  return {
    id: voorkomenId(r.id, k.datum), soort: 'taak', titel: r.titel, datum: k.datum, voor: r.voor,
    ...(r.ookVoor ? { ookVoor: r.ookVoor } : {}), ...(r.spulId !== undefined ? { spulId: r.spulId } : {}),
    klaar, klaarOp: klaar ? a?.klaarOp ?? k.datum : null, voorkomenVan: r.id,
    versie: r.versie, sync: r.sync ?? (a?.wachtend ? 'wachtend' : undefined),
  };
}

/** De keer van een reeks op één dag (voor de Agenda), of niets. */
export function kerenOp(r: HerhaalTaak, datum: Datum, vandaag: Datum): Taak[] {
  // Eerst de goedkope vraag: een doorlopende maand rekent dit voor honderden dagen per keer tekenen uit.
  if (!komtVoorOp(r.datum, r.regel, datum)) return [];
  return kerenTussen(alsReeks(r), datum, datum, vandaag).map(k => maakKeer(r, k));
}

/**
 * Wat een lijst van een reeks toont, zodat hij nooit volloopt: hoogstens één open keer (de gemiste, anders die van vandaag,
 * anders de eerstvolgende) en wat de afgelopen week is afgevinkt. Is de gemiste keer afgevinkt, dan komt de volgende.
 */
export function lijstKeren(r: HerhaalTaak, vandaag: Datum): Taak[] {
  const reeks = alsReeks(r);
  const eerder = kerenTussen(reeks, plusDagen(vandaag, -TERUG_DAGEN), vandaag, vandaag);
  const vooruit: TaakKeer[] = [];
  let volgende = eerder.find(k => k.staat !== 'gedaan');
  for (let i = 0; !volgende && i < VOORUIT_DAGEN.length; i++) {
    const keren = kerenTussen(reeks, plusDagen(vandaag, 1), plusDagen(vandaag, VOORUIT_DAGEN[i]), vandaag);
    volgende = keren.find(k => k.staat === 'open');
    if (volgende) vooruit.push(...keren.filter(k => k.datum < volgende!.datum), volgende);
  }
  // Vooruit afgevinkt terwijl er eerder nog een keer openstaat: hoort ook bij wat recent is afgerond (op klaarOp).
  const al = new Set([...eerder, ...vooruit].map(k => k.datum));
  const vooruitKlaar = r.afwijkingen
    .filter(a => a.staat === 'gedaan' && a.datum > vandaag && !al.has(a.datum) && (a.klaarOp ?? a.datum) >= plusDagen(vandaag, -TERUG_DAGEN))
    .flatMap(a => kerenTussen(reeks, a.datum, a.datum, vandaag));
  return [...eerder, ...vooruit, ...vooruitKlaar].map(k => maakKeer(r, k));
}

/** Zet naast elke reeks haar keren voor de lijsten. Zonder herhalende taken blijft de lijst precies dezelfde. */
export function metKeren(items: Item[], vandaag: Datum): Item[] {
  if (!items.some(i => i.soort === 'taakreeks')) return items;
  return items.flatMap((i): Item[] => (i.soort === 'taakreeks' ? [{ ...i, vandaag }, ...lijstKeren(i, vandaag)] : [i]));
}

export const vindReeks = (items: Item[], id: string | undefined): HerhaalTaak | undefined =>
  id === undefined ? undefined : items.find((i): i is HerhaalTaak => i.soort === 'taakreeks' && i.id === id);

/** Een taak op id, ook een keer ("reeks@datum") die niet in de lijsten staat, zoals een dag verderop in de Agenda. */
export function vindTaak(items: Item[], id: string, vandaag: Datum): Taak | undefined {
  const los = items.find((i): i is Taak => i.soort === 'taak' && i.id === id);
  if (los) return los;
  const v = leesVoorkomenId(id);
  const reeks = v ? vindReeks(items, v.reeksId) : undefined;
  return v && reeks && isGeldigeDatum(v.datum) ? kerenOp(reeks, v.datum, vandaag)[0] : undefined;
}

/** Staat de reeks op deze dag al met een eigen keer? Dan zou een verplaatste keer dubbel staan. */
export function staatErAl(items: Item[], r: HerhaalTaak, van: Datum, naar: Datum): boolean {
  if (van === naar) return false;
  // Een eerder losgemaakte keer van dezelfde reeks die al op die dag staat (zoals wordtDubbel bij afspraken).
  if (items.some(i => i.soort === 'taak' && i.reeksId === r.id && i.datum === naar)) return true;
  const weg = r.afwijkingen.some(a => a.datum === naar && (a.staat === 'overgeslagen' || a.staat === 'losgemaakt'));
  return !weg && komtVoorOp(r.datum, r.regel, naar);
}

// ---- Kiezen hoe een taak herhaalt ----
export type HerhaalSoort = 'geen' | 'dagelijks' | 'wekelijks' | 'twee-weken' | 'maandelijks' | 'jaarlijks' | 'zo-laten';
export interface HerhaalKeuze {
  soort: HerhaalSoort;
  /** Bij (om de twee) weken: de gekozen dagen; leeg = de dag van de taak zelf. */
  dagen: Weekdag[];
  tot: Datum | '';
  /** Een regel die dit formulier niet kent (van een nieuwere app): blijft staan tot je iets anders kiest. */
  eigen?: Herhaalregel;
}
export const GEEN_HERHALING: HerhaalKeuze = { soort: 'geen', dagen: [], tot: '' };
export const WEEKDAGEN: { id: Weekdag; kort: string; naam: string }[] = [
  { id: 'MO', kort: 'ma', naam: 'maandag' }, { id: 'TU', kort: 'di', naam: 'dinsdag' }, { id: 'WE', kort: 'wo', naam: 'woensdag' },
  { id: 'TH', kort: 'do', naam: 'donderdag' }, { id: 'FR', kort: 'vr', naam: 'vrijdag' }, { id: 'SA', kort: 'za', naam: 'zaterdag' },
  { id: 'SU', kort: 'zo', naam: 'zondag' },
];
export const weekdagVan = (d: Datum): Weekdag => WEEKDAGEN[(vanDatum(d).getDay() + 6) % 7].id;

export function keuzeVan(r: Herhaalregel): HerhaalKeuze {
  const iv = r.interval ?? 1, dagen = (r.byday ?? []) as Weekdag[], tot = r.until ?? '';
  const basis = { dagen: r.freq === 'weekly' && dagen.length > 1 ? dagen : [], tot };
  if (r.count == null && r.freq === 'weekly' && iv <= 2) return { ...basis, soort: iv === 2 ? 'twee-weken' : 'wekelijks' };
  if (r.count == null && iv === 1 && !dagen.length && r.freq !== 'weekly') {
    return { ...basis, soort: r.freq === 'daily' ? 'dagelijks' : r.freq === 'monthly' ? 'maandelijks' : 'jaarlijks' };
  }
  return { ...basis, soort: 'zo-laten', eigen: r };
}

/** De regel en de eerste keer bij een keuze: de eerste dag vanaf `dag` die bij de gekozen weekdagen past. null = geen herhaling. */
export function regelUitKeuze(k: HerhaalKeuze, dag: Datum): { datum: Datum; regel: Herhaalregel } | null {
  const until = k.tot || null;
  switch (k.soort) {
    case 'geen': return null;
    case 'zo-laten': return k.eigen ? { datum: dag, regel: { ...k.eigen, until } } : null;
    case 'dagelijks': return { datum: dag, regel: { freq: 'daily', interval: 1, until } };
    case 'maandelijks': return { datum: dag, regel: { freq: 'monthly', interval: 1, until } };
    case 'jaarlijks': return { datum: dag, regel: { freq: 'yearly', interval: 1, until } };
    default: {
      const dagen = WEEKDAGEN.map(w => w.id).filter(w => k.dagen.includes(w));
      let datum = dag;
      while (dagen.length && !dagen.includes(weekdagVan(datum))) datum = plusDagen(datum, 1);
      return { datum, regel: { freq: 'weekly', interval: k.soort === 'twee-weken' ? 2 : 1, ...(dagen.length > 1 ? { byday: dagen } : {}), until } };
    }
  }
}

/** Waarom een herhaling niet kan, in gewone taal; null = in orde. */
export function herhaalFout(datum: Datum, regel: Herhaalregel): string | null {
  const fouten = controleerRegel(datum, regel);
  return !fouten.length ? null : fouten.includes('until') ? 'De laatste keer ligt vóór de eerste keer.' : 'Deze herhaling past niet bij de gekozen dag.';
}

const ritme = (datum: Datum, r: Herhaalregel) => JSON.stringify([datum, r.freq, r.interval ?? 1, r.byday?.length ? [...r.byday].sort() : null, r.count ?? null]);

/**
 * De hele reeks krijgt een andere dag of een ander ritme. Dat geldt vanaf nu: begint hij vóór vandaag, dan wordt de eerste
 * keer de eerstvolgende. Zo verschijnen er geen nieuwe "gemiste" keren in het verleden. Alleen een andere einddatum laat de
 * eerste keer staan.
 */
export function nieuwRitme(oud: HerhaalTaak, datum: Datum, regel: Herhaalregel, vandaag: Datum): { datum: Datum; regel: Herhaalregel } {
  if (datum >= vandaag || ritme(oud.datum, oud.regel) === ritme(datum, regel)) return { datum, regel };
  for (const dagen of VOORUIT_DAGEN) {
    const [eerste] = datumsTussen(datum, regel, vandaag, plusDagen(vandaag, dagen));
    if (eerste) return { datum: eerste, regel };
  }
  return { datum, regel };
}

/** De hele reeks verplaatsen vanuit één keer: die keer gaat van `van` naar `naar`, en de andere schuiven even ver mee. */
export function verplaatsReeks(r: HerhaalTaak, van: Datum, naar: Datum, vandaag: Datum): { datum: Datum; regel: Herhaalregel } {
  const { regel } = r;
  const komend = VOORUIT_DAGEN.map(n => datumsTussen(r.datum, regel, vandaag, plusDagen(vandaag, n))).find(d => d.length) ?? [van];
  if (regel.freq === 'weekly') {
    const dagen = (regel.byday?.length ? regel.byday : [weekdagVan(r.datum)]) as Weekdag[];
    const gekozen = new Set([...dagen.filter(d => d !== weekdagVan(van)), weekdagVan(naar)]);
    // Om de twee weken: verschuift de keer naar een andere week, dan schuift het ritme mee.
    const weken = verschilInDagen(maandagVan(van), maandagVan(naar));
    const basis = plusDagen(maandagVan(komend[0]), weken), stap = 7 * (regel.interval ?? 1);
    // Nooit vóór de eerste keer, tenzij die eerste keer zelf naar voren gaat; en nooit in het verleden.
    const ondergrens = [vandaag, r.datum < naar ? r.datum : naar].sort().at(-1)!;
    let d = basis > ondergrens ? basis : ondergrens;
    while (!gekozen.has(weekdagVan(d)) || verschilInDagen(basis, maandagVan(d)) % stap !== 0) d = plusDagen(d, 1);
    const { byday: _, ...rest } = regel;
    return { datum: d, regel: gekozen.size > 1 ? { ...rest, byday: WEEKDAGEN.map(w => w.id).filter(w => gekozen.has(w)) } : rest };
  }
  const schuif = verschilInDagen(van, naar);
  const datum = komend.map(d => plusDagen(d, schuif)).find(d => d >= vandaag) ?? naar;
  return { datum, regel };
}
