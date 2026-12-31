// Centraal zoeken (Zoek Designlab, variant B; 29 december 2026). Zoekt alleen in wat dit lid al mag zien: de server (online)
// en de filters van de demo hebben de rest er al uit gehaald (besluit 14). Van een privé-afspraak van een ander weten we
// alleen "bezet"; die komt nooit in een uitkomst.
// Eén huishoud-item geeft één uitkomst, hoeveel weergaven het ook heeft: een reeks alleen de eerstvolgende keer, een taak van
// een plan of vakantie één keer, een document bij meer spullen één keer, een pakitem als deel van zijn vakantie.
import { verschilInDagen, dagLabel, plusDagen, vanDatum } from './datum';
import { voorkomenDatums, voorkomenId } from './herhaling';
import { taakMensen } from './mensen';
import { planStand } from './plan';
import { isBezetVanAnder } from './rechten';
import { garantieStand, garantieTekst, normaal, SOORT_NAAM, spullenVan, woordPast } from './spullen/logica';
import type { SpullenGegevens } from './spullen/types';
import type { Gegevens } from './store';
import { kerenOp } from './taakreeks';
import type { Afspraak, Datum, HerhaalTaak, Huishouden, Item, Taak } from './types';
import { periode } from './vakantie';

export type ZoekCategorie = 'agenda' | 'taken' | 'spullen' | 'documenten' | 'boodschappen';
export const ZOEK_CATEGORIEEN: { id: ZoekCategorie; naam: string }[] = [
  { id: 'agenda', naam: 'Agenda' }, { id: 'taken', naam: 'Taken' }, { id: 'spullen', naam: 'Spullen' },
  { id: 'documenten', naam: 'Documenten' }, { id: 'boodschappen', naam: 'Boodschappen' },
];

export type ZoekSoort = 'afspraak' | 'vakantie' | 'taak' | 'plan' | 'spul' | 'document' | 'boodschap';

export interface ZoekUitkomst {
  /** Uniek per huishoud-item. */
  sleutel: string;
  categorie: ZoekCategorie;
  soort: ZoekSoort;
  id: string;
  /** Alleen bij een afspraak: de dag die opent. */
  datum?: Datum;
  titel: string;
  sub: string;
}

interface Ingang extends ZoekUitkomst {
  titelWoorden: string[];
  meer: string[];
  /** Onderdelen die geen eigen uitkomst zijn (wat er op de inpaklijst staat). */
  delen?: { woorden: string[]; sub: string }[];
  /** Lager is eerder, binnen de categorie. */
  rang: number;
  voorbij?: boolean;
}

export interface ZoekBron {
  gegevens: Pick<Gegevens, 'items' | 'vakanties' | 'pakitems' | 'plannen'>;
  spullen: SpullenGegevens | null;
  huishouden: Huishouden;
  vandaag: Datum;
  /** Plannen staat aan (plannenAan). */
  plannen: boolean;
}

/** De woorden van een tekst; van "wc-papier" ook de losse delen. */
function woorden(...tekst: (string | undefined | null)[]): string[] {
  const heel = normaal(tekst.filter(Boolean).join(' ')).split(' ').filter(Boolean);
  return [...new Set(heel.flatMap(w => (w.includes('-') ? [w, ...w.split('-').filter(Boolean)] : [w])))];
}

const DAG_MAAND = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long' });
/** "Vandaag", "Morgen", "8 januari", en in een ander jaar "8 januari 2027". */
export function zoekDatum(d: Datum, vandaag: Datum): string {
  if (Math.abs(verschilInDagen(vandaag, d)) <= 1) return dagLabel(d, vandaag);
  const kort = DAG_MAAND.format(vanDatum(d));
  return d.slice(0, 4) === vandaag.slice(0, 4) ? kort : `${kort} ${d.slice(0, 4)}`;
}

const VENSTER = { dagelijks: 40, wekelijks: 70, maandelijks: 370, jaarlijks: 1500 } as const;
const VOORBIJ = 100_000;

/** De dag van een reeks die je zoekt: de eerstvolgende, en van een afgelopen reeks de laatste. Null: geen enkele meer. */
function dagVanReeks(a: Afspraak, vandaag: Datum): Datum | null {
  const h = a.herhaling!, begin = a.datum > vandaag ? a.datum : vandaag;
  for (const n of [1, 6]) {
    const [eerst] = voorkomenDatums(a.datum, h, begin, plusDagen(begin, VENSTER[h.freq] * n));
    if (eerst) return eerst;
  }
  const eind = h.tot && h.tot < vandaag ? h.tot : vandaag;
  for (const n of [1, 6]) {
    const laatst = voorkomenDatums(a.datum, h, plusDagen(eind, -VENSTER[h.freq] * n), eind).pop();
    if (laatst) return laatst;
  }
  return null;
}

/** De laatst afgevinkte keer van een herhalende taak die is afgelopen. */
function laatsteKeer(r: HerhaalTaak, vandaag: Datum): Taak[] {
  const laatst = r.afwijkingen.filter(a => a.staat === 'gedaan').map(a => a.datum).sort().at(-1);
  return laatst ? kerenOp(r, laatst, vandaag) : [];
}

/** Alles waarin je kunt zoeken. Eén keer per wijziging van de gegevens; zoeken zelf is daarna per toets snel. */
export function maakZoekindex({ gegevens, spullen, huishouden, vandaag, plannen }: ZoekBron): Ingang[] {
  const uit: Ingang[] = [];
  const naam = (id: string) => huishouden.leden.find(l => l.id === id)?.naam;
  // Een herhalende taak is één uitkomst: haar keren in `items` (de open keer eerst). Staat er geen meer, dan de laatste die is afgevinkt.
  const metKeer = new Set(gegevens.items.flatMap(i => (i.soort === 'taak' && i.voorkomenVan ? [i.voorkomenVan] : [])));
  const items = gegevens.items.flatMap((i): Exclude<Item, HerhaalTaak>[] => (i.soort !== 'taakreeks' ? [i] : metKeer.has(i.id) ? [] : laatsteKeer(i, vandaag)));
  const punt = (...delen: (string | undefined | null | false)[]) => delen.filter(Boolean).join(' · ');

  for (const i of items) {
    if (i.soort === 'afspraak') {
      if (isBezetVanAnder(i, huishouden.ik) || !i.titel?.trim()) continue;
      const datum = i.herhaling ? dagVanReeks(i, vandaag) : i.datum;
      if (!datum) continue;
      const over = verschilInDagen(vandaag, !i.herhaling && i.eindDatum && i.eindDatum > datum ? i.eindDatum : datum);
      uit.push({
        // Een los aangepaste keer hoort bij de reeks, zolang hij hetzelfde heet.
        sleutel: `afspraak:${i.reeksId ? `${i.reeksId}:${normaal(i.titel)}` : i.herhaling ? `${i.id}:${normaal(i.titel)}` : i.id}`,
        categorie: 'agenda', soort: 'afspraak', id: i.herhaling ? voorkomenId(i.id, datum) : i.id, datum,
        titel: i.titel, sub: punt(zoekDatum(datum, vandaag), i.start ?? 'Hele dag', i.plek),
        titelWoorden: woorden(i.titel), meer: woorden(i.plek, i.notities, i.voorbereiding, ...i.wie.map(naam)),
        rang: over >= 0 ? Math.max(0, verschilInDagen(vandaag, datum)) : VOORBIJ - over, voorbij: over < 0,
      });
    } else if (i.soort === 'taak') {
      if (!i.titel?.trim()) continue;
      uit.push({
        // Een los aangepaste keer hoort bij de reeks, zolang hij hetzelfde heet (zoals bij afspraken).
        sleutel: `taak:${i.voorkomenVan ?? i.reeksId ? `${i.voorkomenVan ?? i.reeksId}:${normaal(i.titel)}` : i.id}`, categorie: 'taken', soort: 'taak', id: i.id, titel: i.titel,
        sub: punt(i.klaar ? 'Afgerond' : i.datum ? zoekDatum(i.datum, vandaag) : 'Geen datum', taakMensen(i).map(naam).filter(Boolean).join(', ')),
        titelWoorden: woorden(i.titel), meer: woorden(...taakMensen(i).map(naam)),
        rang: i.klaar ? VOORBIJ : i.datum ? Math.max(0, verschilInDagen(vandaag, i.datum)) : VOORBIJ / 2, voorbij: i.klaar,
      });
    } else {
      if (!i.naam?.trim()) continue;
      uit.push({
        // Hetzelfde product staat voor het huishouden maar één keer op de lijst, ook als het er dubbel in staat.
        sleutel: `boodschap:${normaal(i.naam) || i.id}`, categorie: 'boodschappen', soort: 'boodschap', id: i.id, titel: i.naam,
        sub: i.afgevinkt ? 'Afgevinkt' : i.later ? 'Later nodig' : 'Nu te kopen',
        titelWoorden: woorden(i.naam), meer: [], rang: i.afgevinkt ? 2 : i.later ? 1 : 0, voorbij: i.afgevinkt,
      });
    }
  }

  for (const v of gegevens.vakanties) {
    const over = v.vertrek ? verschilInDagen(vandaag, v.vertrek) : null;
    const weg = !!v.vertrek && (v.terug ?? v.vertrek) < vandaag;
    uit.push({
      sleutel: `vakantie:${v.id}`, categorie: 'agenda', soort: 'vakantie', id: v.id, titel: v.naam, sub: punt('Vakantie', periode(v, vandaag)),
      titelWoorden: woorden(v.naam), meer: woorden('vakantie', v.bestemming, v.notities),
      delen: gegevens.pakitems.filter(p => p.vakantieId === v.id).map(p => ({ woorden: woorden(p.naam), sub: `Op de inpaklijst: ${p.naam}` })),
      rang: over === null ? VOORBIJ / 2 : weg ? VOORBIJ - over : Math.max(0, over), voorbij: weg,
    });
  }

  if (plannen) for (const p of gegevens.plannen) {
    const taken = gegevens.items.filter(i => i.soort === 'taak' && i.planId === p.id);
    uit.push({
      sleutel: `plan:${p.id}`, categorie: 'taken', soort: 'plan', id: p.id, titel: p.titel,
      sub: punt('Plan', planStand(p, taken as Extract<typeof taken[number], { soort: 'taak' }>[])),
      titelWoorden: woorden(p.titel), meer: woorden('plan', p.omschrijving, ...p.wie.map(naam)),
      rang: p.afgerondOp ? VOORBIJ : VOORBIJ / 2, voorbij: !!p.afgerondOp,
    });
  }

  if (spullen) {
    for (const s of spullen.spullen) {
      if (s.verwijderdOp) continue;
      const g = garantieStand(s, vandaag);
      uit.push({
        sleutel: `spul:${s.id}`, categorie: 'spullen', soort: 'spul', id: s.id, titel: s.naam,
        sub: punt(s.ruimte?.trim() || s.categorie || s.merk, g.soort !== 'geen' && garantieTekst(g)) || 'Spullen',
        titelWoorden: woorden(s.naam), meer: woorden(s.categorie, s.merk, s.model, s.winkel, s.ruimte, s.serienummer, s.bestelnummer, s.notities, g.soort !== 'geen' ? 'garantie' : null),
        rang: g.soort === 'bijna' ? g.dagen : 1000,
      });
    }
    for (const d of spullen.documenten) {
      if (d.verwijderdOp) continue;
      const bij = spullenVan(spullen, d.id);
      uit.push({
        sleutel: `document:${d.id}`, categorie: 'documenten', soort: 'document', id: d.id, titel: d.titel,
        sub: punt(SOORT_NAAM[d.soort], d.datum && zoekDatum(d.datum, vandaag), d.type === 'application/pdf' ? 'PDF' : 'Foto'),
        titelWoorden: woorden(d.titel), meer: woorden(SOORT_NAAM[d.soort], d.datum, ...bij.flatMap(s => [s.naam, s.categorie, s.merk, s.model, s.winkel, s.ruimte])),
        rang: d.datum ? VOORBIJ / 2 - verschilInDagen('2000-01-01', d.datum) : VOORBIJ,
      });
    }
  }
  return uit;
}

/** Tijdens het typen telt elk begin van een woord ("ta" vindt Tandarts); nooit een stuk midden in een woord. */
const past = (zoek: string[], in_: string[]) => zoek.every(z => in_.some(w => w.startsWith(z) || woordPast(z, w)));

const kaal = ({ sleutel, categorie, soort, id, datum, titel, sub }: Ingang, andereSub?: string): ZoekUitkomst =>
  ({ sleutel, categorie, soort, id, titel, sub: andereSub ?? sub, ...(datum ? { datum } : {}) });

/** De uitkomsten, beste eerst binnen elke categorie, elk huishoud-item één keer. */
export function zoek(index: Ingang[], tekst: string, categorie: ZoekCategorie | null = null): ZoekUitkomst[] {
  const q = normaal(tekst), termen = q.split(' ').filter(Boolean);
  if (!termen.length) return [];
  const raak: { i: Ingang; score: number; sub?: string }[] = [];
  for (const i of index) {
    if (categorie && i.categorie !== categorie) continue;
    if (past(termen, i.titelWoorden)) raak.push({ i, score: normaal(i.titel).startsWith(q) ? 0 : 1 });
    else if (past(termen, [...i.titelWoorden, ...i.meer])) raak.push({ i, score: 2 });
    else {
      const deel = i.delen?.find(d => past(termen, [...d.woorden, ...i.titelWoorden]));
      if (deel) raak.push({ i, score: 3, sub: deel.sub });
    }
  }
  return ontdubbel(raak.sort((a, b) => a.score - b.score || volgorde(a.i, b.i))).map(r => kaal(r.i, r.sub));
}

const volgorde = (a: Ingang, b: Ingang) => a.rang - b.rang || a.titel.localeCompare(b.titel, 'nl');
function ontdubbel<T extends { i: Ingang }>(lijst: T[]): T[] {
  const gezien = new Set<string>();
  return lijst.filter(({ i }) => !gezien.has(i.sleutel) && !!gezien.add(i.sleutel));
}

/**
 * "Misschien zoek je dit": uit de echte gegevens. In Alles van elke categorie het eerste wat nu telt: de volgende afspraak,
 * de eerste open taak, het spul waarvan de garantie bijna afloopt en het nieuwste document. In één categorie de eerste paar.
 */
export function suggesties(index: Ingang[], categorie: ZoekCategorie | null = null): ZoekUitkomst[] {
  const lijst = ontdubbel(index.filter(i => !i.voorbij).sort(volgorde).map(i => ({ i }))).map(r => r.i);
  if (categorie) return lijst.filter(i => i.categorie === categorie).slice(0, 6).map(i => kaal(i));
  return (['spullen', 'agenda', 'taken', 'documenten'] as const).flatMap(c => lijst.find(i => i.categorie === c) ?? []).map(i => kaal(i));
}

// ---------------------------------------------------------------------------------------------
// Recent gezocht: per lid (dus per account én huishouden) op dit toestel, niet op de server. De demo onthoudt het alleen
// tot de pagina sluit. Bij uitloggen gaat het weg, want een zoekwoord kan iets persoonlijks zeggen.
// ---------------------------------------------------------------------------------------------
const VOORVOEGSEL = 'thuisplanner-gezocht:';
const MAX_RECENT = 5;

export function leesRecent(lid: string): string[] {
  try {
    const x: unknown = JSON.parse(globalThis.localStorage?.getItem(VOORVOEGSEL + lid) ?? '[]');
    return Array.isArray(x) ? x.filter((t): t is string => typeof t === 'string').slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

export function bewaarRecent(lid: string, lijst: string[]): void {
  try {
    if (lijst.length) globalThis.localStorage?.setItem(VOORVOEGSEL + lid, JSON.stringify(lijst));
    else globalThis.localStorage?.removeItem(VOORVOEGSEL + lid);
  } catch { /* geen opslag: geldt tot het sluiten */ }
}

/** Een zoekopdracht vooraan; dezelfde nog eens komt niet dubbel. Eén letter telt niet. */
export function metRecent(lijst: string[], tekst: string): string[] {
  const t = tekst.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (normaal(t).length < 2) return lijst;
  return [t, ...lijst.filter(x => normaal(x) !== normaal(t))].slice(0, MAX_RECENT);
}

/** Bij uitloggen: van alle leden op dit toestel. */
export function vergeetRecent(): void {
  try {
    const ls = globalThis.localStorage;
    Object.keys(ls).filter(k => k.startsWith(VOORVOEGSEL)).forEach(k => ls.removeItem(k));
  } catch { /* niets te wissen */ }
}
