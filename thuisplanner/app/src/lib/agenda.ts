// De agendalogica, los van de weergave (Agenda 2.0, stap 1): welke periode je ziet, wat er op een dag staat en hoe de taken
// zijn ingedeeld. Pure functies zonder scherm. Elke weergave van de Agenda gebruikt deze regels, zodat een afspraak, het
// gezinsfilter, "Bezet" en de vakanties overal hetzelfde werken.
import type { Staat } from './acties';
import type { AgendaWeergave } from './context';
import { langeDatumHoofdletter, maandagVan, plusDagen, vanDatum, verschilInDagen, weekBereik, weekNummer } from './datum';
import { evenementenOp } from './evenement';
import { taakPast, type GezinsFilter } from './filter';
import { beschrijfDag, dagInhoud, maandBegin, plusMaanden } from './kalender';
import type { Afspraak, Datum, Evenement, Item, LidId, Taak, Tijd, Vakantie } from './types';
import { TAAKWEERGAVE_STANDAARD, taakSoort, toonInLijst, vakantiesOp } from './vakantie';
import { isTaak, isVoorbij, takenZonderDatum } from './vandaag';

export const MAANDEN = ['Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni', 'Juli', 'Augustus', 'September', 'Oktober', 'November', 'December'];

/** Nu: de dag en de tijd waarmee de app rekent. */
export interface Klok { vandaag: Datum; nu: Tijd }

export interface Periode {
  titel: string;
  /** De tweede regel (de datum, of het bereik met het weeknummer); leeg als de titel alles al zegt. */
  sub: string;
  /** De periode bevat vandaag: "Naar vandaag" is dan niet nodig. */
  isNu: boolean;
  eenheid: 'dag' | 'week' | 'maand';
}

/** De titel van de zichtbare periode. Taken heeft geen periode; daarvoor telt de maand van de datum. */
export function periode(weergave: AgendaWeergave, datum: Datum, vandaag: Datum): Periode {
  if (weergave === 'dag') {
    const titel = dagTitel(datum, vandaag), lang = langeDatumHoofdletter(datum);
    return { titel, sub: titel === lang ? '' : lang, isNu: datum === vandaag, eenheid: 'dag' };
  }
  if (weergave === 'week') {
    const maandag = maandagVan(datum);
    return { titel: weekTitel(datum, vandaag), sub: `${weekBereik(maandag)} · week ${weekNummer(datum)}`, isNu: maandag === maandagVan(vandaag), eenheid: 'week' };
  }
  const d = vanDatum(datum);
  return { titel: `${MAANDEN[d.getMonth()]} ${d.getFullYear()}`, sub: '', isNu: maandBegin(datum) === maandBegin(vandaag), eenheid: 'maand' };
}

/** Eén periode verder (1) of terug (-1). */
export function stapDatum(weergave: AgendaWeergave, datum: Datum, n: number): Datum {
  return weergave === 'dag' ? plusDagen(datum, n) : weergave === 'week' ? plusDagen(datum, 7 * n) : plusMaanden(datum, n);
}

/**
 * Een week verder of terug in de doorlopende weeklijst (variant B, K2): je begint bovenaan, op maandag. In de week van
 * vandaag begin je bij vandaag.
 */
export function stapWeek(datum: Datum, n: number, vandaag: Datum): Datum {
  const maandag = plusDagen(maandagVan(datum), 7 * n);
  return maandag === maandagVan(vandaag) ? vandaag : maandag;
}

/**
 * De stippen onder een dag in de weekstrip: één per persoon met een afspraak, hoogstens vier (daarna "+"). null staat voor
 * een afspraak van het hele gezin.
 */
export function dagStippen(afspraken: Afspraak[]): { wie: (LidId | null)[]; meer: boolean } {
  const wie = [...new Set(afspraken.flatMap<LidId | null>(a => (a.wie.length ? a.wie : [null])))];
  return { wie: wie.slice(0, 4), meer: wie.length > 4 };
}

function dagTitel(d: Datum, vandaag: Datum): string {
  const n = verschilInDagen(vandaag, d);
  return n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : n === -1 ? 'Gisteren' : langeDatumHoofdletter(d);
}

function weekTitel(d: Datum, vandaag: Datum): string {
  const n = verschilInDagen(maandagVan(vandaag), maandagVan(d)) / 7;
  return n === 0 ? 'Deze week' : n === 1 ? 'Volgende week' : n === -1 ? 'Vorige week' : `Week ${weekNummer(d)}`;
}

/** De zeven dagen (maandag tot en met zondag) van de week met deze datum. */
export function weekDagen(datum: Datum): Datum[] {
  const maandag = maandagVan(datum);
  return Array.from({ length: 7 }, (_, n) => plusDagen(maandag, n));
}

export interface DagBeeld {
  afspraken: Afspraak[];
  /** Alle taken van de dag: eerst open, dan klaar. */
  taken: Taak[];
  open: Taak[];
  klaar: Taak[];
  vakanties: { v: Vakantie; vertrek: boolean }[];
  /** Evenementen V1: het evenement zelf (de items niet). Leeg zonder de schakelaar. */
  evenementen: Evenement[];
  /** Niets gepland: geen afspraak, geen taak, geen vakantie en geen evenement. */
  leeg: boolean;
  isVandaag: boolean;
  verleden: boolean;
  /** Deze afspraak op deze dag is geweest. */
  voorbij: (a: Afspraak) => boolean;
}

/** Alles wat een weergave over één dag moet weten, met het gezinsfilter toegepast. */
export function dagBeeld(staat: Pick<Staat, 'items' | 'vakanties'> & Partial<Pick<Staat, 'evenementen'>>, datum: Datum, filter: GezinsFilter, { vandaag, nu }: Klok): DagBeeld {
  const { afspraken, taken } = dagInhoud(staat.items, datum, filter);
  const vakanties = vakantiesOp(staat.vakanties, datum);
  const evenementen = evenementenOp(staat.evenementen ?? [], datum);
  const isVandaag = datum === vandaag, verleden = datum < vandaag;
  return {
    afspraken, taken, open: taken.filter(t => !t.klaar), klaar: taken.filter(t => t.klaar), vakanties, evenementen,
    leeg: !afspraken.length && !taken.length && !vakanties.length && !evenementen.length,
    isVandaag, verleden,
    voorbij: a => verleden || (isVandaag && isVoorbij(a, nu)),
  };
}

/** De afspraken van een periode (tot en met `tot`) per dag, alleen dagen met iets, met het gezinsfilter toegepast. */
function perDag(items: Item[], van: Datum, tot: Datum, filter: GezinsFilter): { datum: Datum; afspraken: Afspraak[] }[] {
  const uit: { datum: Datum; afspraken: Afspraak[] }[] = [];
  for (let datum = van; datum <= tot; datum = plusDagen(datum, 1)) {
    const { afspraken } = dagInhoud(items, datum, filter);
    if (afspraken.length) uit.push({ datum, afspraken });
  }
  return uit;
}
const maandEind = (d: Datum): Datum => plusDagen(plusMaanden(d, 1), -1);

/** Hoeveel afspraken er in de maand van deze datum staan. */
export function aantalInMaand(items: Item[], datum: Datum, filter: GezinsFilter): number {
  return perDag(items, maandBegin(datum), maandEind(datum), filter).reduce((n, d) => n + d.afspraken.length, 0);
}
/** De afspraken na de gekozen dag, tot en met het eind van die maand. */
export function laterInMaand(items: Item[], datum: Datum, filter: GezinsFilter): { datum: Datum; afspraken: Afspraak[] }[] {
  return perDag(items, plusDagen(datum, 1), maandEind(datum), filter);
}

/** De beschrijving van een dag voor schermlezers, met vakantie en evenement erbij: "2 afspraken, 1 taak, Vakantie Frankrijk". */
export function beschrijfBeeld({ afspraken, open, vakanties, evenementen }: Pick<DagBeeld, 'afspraken' | 'open' | 'vakanties' | 'evenementen'>): string {
  return [...(afspraken.length || open.length || !(vakanties.length + evenementen.length) ? [beschrijfDag(afspraken.length, open.length)] : []),
    ...vakanties.map(({ v }) => `Vakantie ${v.naam}`), ...evenementen.map(e => `Evenement ${e.naam}`)].join(', ');
}

export interface TakenBeeld {
  teLaat: Taak[];
  vandaag: Taak[];
  later: Taak[];
  /** Afgerond in de afgelopen week. */
  klaar: Taak[];
  /** Geen open taken, ook niet bij "Zonder datum". */
  leeg: boolean;
}

/** De indeling van de weergave Taken. De taken zonder datum staan in ZonderDatum. */
export function takenBeeld(staat: Pick<Staat, 'items' | 'vakanties'>, filter: GezinsFilter, vandaag: Datum): TakenBeeld {
  const taken = staat.items.filter(isTaak).filter(t => taakPast(t, filter));
  const metDatum = taken.filter(t => t.datum).sort((a, b) => a.datum!.localeCompare(b.datum!));
  const open = metDatum.filter(t => !t.klaar);
  const weekGeleden = plusDagen(vandaag, -7);
  // P7c: alleen wat Zonder datum ook toont (een verborgen voorbereiding telt niet als open taak).
  const zonderOpen = takenZonderDatum(taken, staat.vakanties, vandaag, TAAKWEERGAVE_STANDAARD.agenda).some(t => !t.klaar);
  return {
    teLaat: open.filter(t => t.datum! < vandaag),
    vandaag: open.filter(t => t.datum === vandaag),
    // Besluit Bas (30 november): een vakantietaak na de komende 7 dagen wacht in deze lijst op het moment van haar vakantie
    // (in Dag, Week en Maand staat ze altijd op haar dag).
    later: open.filter(t => t.datum! > vandaag)
      .filter(t => toonInLijst(taakSoort(t, staat.vakanties, vandaag), TAAKWEERGAVE_STANDAARD.agenda)),
    klaar: metDatum.filter(t => t.klaar && (t.klaarOp ?? t.datum!) >= weekGeleden),
    leeg: !open.length && !zonderOpen,
  };
}
