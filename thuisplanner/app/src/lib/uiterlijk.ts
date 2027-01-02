// Uiterlijk (UX-upgrade 2027): licht of donker, het kleurenpalet, de stijl en de indeling van het Overzicht. Alleen de
// eigen weergave, per account en op dit toestel. De indeling en Mijn Vandaag gaan daarnaast mee met het account
// (lib/overzicht-opslag.ts); modus, palet, stijl en de weergaven van Taken en Boodschappen niet.
//
// Vier losse keuzes. Modus, palet en stijl staan als data-theme, data-palet en data-stijl op <html>; de waarden staan in
// ontwerp/tokens.css, styles/uiterlijk.css en styles/stijlen.css. Componenten weten niet welk palet of welke stijl geldt.
// Alleen de indeling kiest een andere opbouw (screens/overzicht). Zonder keuze is alles zoals altijd.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isMijnBoodschappenStandaard, leesMijnBoodschappen, MIJN_BOODSCHAPPEN_STANDAARD, type MijnBoodschappen } from './boodschappen-vorm';
import { isTakenStandaard, leesMijnTaken, TAKEN_STANDAARD, type MijnTaken } from './mijn-taken';
import { isMijnStandaard, leesMijn, MIJN_STANDAARD, type MijnKaart } from './mijn-vandaag';

export type Modus = 'toestel' | 'licht' | 'donker';
/** 'stijl': de kleur die bij de gekozen stijl hoort (bij Standaard is dat Groen). */
export type Palet = 'stijl' | 'groen' | 'bordeaux' | 'blauw';
/** Een palet zoals het in de CSS staat; de laatste vier komen alleen mee met een stijl. */
export type PaletKleur = Exclude<Palet, 'stijl'> | 'leisteen' | 'salie' | 'zand' | 'terracotta';
export type Stijl = 'standaard' | 'samen' | 'helder' | 'flow' | 'focus' | 'blokken';
export type IndelingSoort = 'tijdlijn' | 'gezinsfocus' | 'compact' | 'mijn' | 'lijst' | 'gezinshub' | 'dagritme' | 'weekplanner' | 'volgende' | 'tegels';
/** 'stijl': de indeling die bij de gekozen stijl hoort. Een eigen keuze blijft staan als je van stijl wisselt. */
export type Indeling = 'stijl' | IndelingSoort;
/** De weergave van Taken (Taken Designlab, 30 december 2026). 'lijst': zoals altijd. */
export type TakenVorm = 'lijst' | 'focus' | 'onderwerp' | 'voortgang' | 'mijn';
/** De weergave van Boodschappen (Boodschappen Designlab, 30 december 2026). 'zelf': de keuze die er al was (screens/Boodschappen.tsx). */
export type BoodschappenVorm = 'zelf' | 'route' | 'nulater' | 'overzicht' | 'mijn';
export interface Uiterlijk { modus: Modus; palet: Palet; stijl: Stijl; indeling: Indeling;
  /** De kaarten van de indeling Mijn Vandaag. */ mijn: readonly MijnKaart[]; taken: TakenVorm;
  /** De onderdelen van de weergave Mijn taken. */ mijnTaken: MijnTaken; boodschappen: BoodschappenVorm;
  /** De indeling van de weergave Mijn boodschappen. */ mijnBoodschappen: MijnBoodschappen }

export const MODI: { id: Modus; naam: string; sub?: string }[] = [
  { id: 'toestel', naam: 'Volgt je toestel', sub: 'Donker als je telefoon of computer donker staat' },
  { id: 'licht', naam: 'Licht' },
  { id: 'donker', naam: 'Donker' },
];

/** licht en donker: de achtergrond (--bg), voor de statusbalk van de telefoon; accent: voor het kleurstaal. */
interface Kleuren { licht: string; donker: string; accent: string }
export const PALETTEN: ({ id: Exclude<Palet, 'stijl'>; naam: string } & Kleuren)[] = [
  { id: 'groen', naam: 'Groen', licht: '#f2f4f1', donker: '#121614', accent: '#245c4c' },
  { id: 'bordeaux', naam: 'Bordeaux', licht: '#faf4e9', donker: '#2a1923', accent: '#812b50' },
  { id: 'blauw', naam: 'Blauw', licht: '#edf3ff', donker: '#142348', accent: '#2851c7' },
];

const STIJLPALETTEN: ({ id: PaletKleur } & Kleuren)[] = [
  { id: 'leisteen', licht: '#fcfdfd', donker: '#151c23', accent: '#4c6576' },
  { id: 'salie', licht: '#edf3ee', donker: '#14211c', accent: '#2f6655' },
  { id: 'zand', licht: '#f6f5f0', donker: '#1b201d', accent: '#685131' },
  { id: 'terracotta', licht: '#f9f4ed', donker: '#30251f', accent: '#994833' },
];
export const paletKleuren = (id: PaletKleur) => [...PALETTEN, ...STIJLPALETTEN].find(p => p.id === id)!;

/** Elke stijl met de kleur en de indeling die erbij horen (het ontwerpprototype Samen 4.0). */
export const STIJLEN: { id: Stijl; naam: string; sub: string; palet: PaletKleur; indeling: IndelingSoort }[] = [
  { id: 'standaard', naam: 'Standaard', sub: 'Zoals je gewend bent', palet: 'groen', indeling: 'lijst' },
  { id: 'samen', naam: 'Samen', sub: 'Warm, het gezin centraal', palet: 'bordeaux', indeling: 'gezinshub' },
  { id: 'helder', naam: 'Helder', sub: 'Compact en rustig', palet: 'leisteen', indeling: 'dagritme' },
  { id: 'flow', naam: 'Flow', sub: 'De hele week in beeld', palet: 'salie', indeling: 'weekplanner' },
  { id: 'focus', naam: 'Focus', sub: 'Eén ding tegelijk', palet: 'zand', indeling: 'volgende' },
  { id: 'blokken', naam: 'Blokken', sub: 'Alles in tegels', palet: 'terracotta', indeling: 'tegels' },
];
export const INDELINGEN: { id: IndelingSoort; naam: string; sub: string }[] = [
  // De vier van het Vandaag Designlab (29 december 2026); daaronder de indelingen van de stijlen.
  { id: 'tijdlijn', naam: 'Tijdlijn', sub: 'Je dag van vroeg naar laat' },
  { id: 'gezinsfocus', naam: 'Gezinsfocus', sub: 'Eerst wat aandacht vraagt' },
  { id: 'compact', naam: 'Compact', sub: 'Meer in beeld, korte regels' },
  { id: 'mijn', naam: 'Mijn Vandaag', sub: 'Kies zelf je kaarten' },
  { id: 'lijst', naam: 'Lijst', sub: 'Afspraken en taken onder elkaar' },
  { id: 'gezinshub', naam: 'Gezinshub', sub: 'Vandaag per gezinslid' },
  { id: 'dagritme', naam: 'Dagritme', sub: 'De dag op volgorde van tijd' },
  { id: 'weekplanner', naam: 'Weekplanner', sub: 'De week per dag' },
  { id: 'volgende', naam: 'Volgende actie', sub: 'Eén afspraak en één taak' },
  { id: 'tegels', naam: 'Tegels', sub: 'Elk onderdeel een blok' },
];

export const TAKENVORMEN: { id: TakenVorm; naam: string; sub: string }[] = [
  { id: 'lijst', naam: 'Lijst', sub: 'Te laat, vandaag en komende dagen' },
  { id: 'focus', naam: 'Focus', sub: 'Wat vandaag aandacht vraagt' },
  { id: 'onderwerp', naam: 'Per onderwerp', sub: 'Bij elkaar wat bij elkaar hoort' },
  { id: 'voortgang', naam: 'Voortgang', sub: 'Van te doen naar klaar' },
  { id: 'mijn', naam: 'Mijn taken', sub: 'Kies zelf je onderdelen' },
];

export const BOODSCHAPPENVORMEN: { id: Exclude<BoodschappenVorm, 'zelf'>; naam: string; sub: string }[] = [
  { id: 'route', naam: 'Winkelroute', sub: 'Per categorie, met je voortgang' },
  { id: 'nulater', naam: 'Nu & later', sub: 'Wat nu mee moet en wat kan wachten' },
  { id: 'overzicht', naam: 'Overzicht', sub: 'Categorieën als tegels' },
  { id: 'mijn', naam: 'Mijn boodschappen', sub: 'Kies zelf je indeling' },
];

const stijlVan = (id: Stijl) => STIJLEN.find(s => s.id === id)!;
/** Het palet en de indeling die echt gelden. */
export const geldendPalet = (u: Uiterlijk): PaletKleur => (u.palet === 'stijl' ? stijlVan(u.stijl).palet : u.palet);
export const geldendeIndeling = (u: Uiterlijk): IndelingSoort => (u.indeling === 'stijl' ? stijlVan(u.stijl).indeling : u.indeling);

export const UITERLIJK_STANDAARD: Uiterlijk = Object.freeze({ modus: 'toestel', palet: 'stijl', stijl: 'standaard', indeling: 'stijl', mijn: MIJN_STANDAARD, taken: 'lijst', mijnTaken: TAKEN_STANDAARD,
  boodschappen: 'zelf', mijnBoodschappen: MIJN_BOODSCHAPPEN_STANDAARD });

export const isStandaardUiterlijk = (u: Uiterlijk): boolean =>
  isMijnStandaard(u.mijn) && isTakenStandaard(u.mijnTaken) && isMijnBoodschappenStandaard(u.mijnBoodschappen)
  && (['modus', 'palet', 'stijl', 'indeling', 'taken', 'boodschappen'] as const).every(k => u[k] === UITERLIJK_STANDAARD[k]);

/**
 * Wat er bewaard is → een geldige keuze. Onbekend of ongeldig = de standaard. Een keuze van vóór de stijlen (zonder `stijl`)
 * met Groen wordt "Past bij de stijl": dat ziet er precies zo uit, en Groen was toen ook wat je had zonder te kiezen.
 */
export function leesUiterlijk(ruw: unknown): Uiterlijk {
  const o = ruw && typeof ruw === 'object' ? (ruw as Record<string, unknown>) : {};
  return {
    modus: MODI.find(m => m.id === o.modus)?.id ?? UITERLIJK_STANDAARD.modus,
    palet: o.palet === 'groen' && !('stijl' in o) ? 'stijl' : PALETTEN.find(p => p.id === o.palet)?.id ?? UITERLIJK_STANDAARD.palet,
    stijl: STIJLEN.find(s => s.id === o.stijl)?.id ?? UITERLIJK_STANDAARD.stijl,
    indeling: INDELINGEN.find(i => i.id === o.indeling)?.id ?? UITERLIJK_STANDAARD.indeling,
    mijn: leesMijn(o.mijn),
    taken: TAKENVORMEN.find(v => v.id === o.taken)?.id ?? UITERLIJK_STANDAARD.taken,
    mijnTaken: leesMijnTaken(o.mijnTaken),
    boodschappen: BOODSCHAPPENVORMEN.find(v => v.id === o.boodschappen)?.id ?? UITERLIJK_STANDAARD.boodschappen,
    mijnBoodschappen: leesMijnBoodschappen(o.mijnBoodschappen),
  };
}

/** Zet de keuze op de pagina, ook voor de kleur van de statusbalk (theme-color in index.html). */
export function pasUiterlijkToe(u: Uiterlijk): void {
  const { modus, stijl } = u;
  const palet = geldendPalet(u);
  const el = document.documentElement;
  if (modus === 'toestel') el.removeAttribute('data-theme'); else el.setAttribute('data-theme', modus === 'licht' ? 'light' : 'dark');
  if (palet === 'groen') el.removeAttribute('data-palet'); else el.setAttribute('data-palet', palet);
  if (stijl === 'standaard') el.removeAttribute('data-stijl'); else el.setAttribute('data-stijl', stijl);
  const p = paletKleuren(palet);
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m => {
    const toestelDonker = (m.getAttribute('media') ?? '').includes('dark');
    m.content = modus === 'donker' || (modus === 'toestel' && toestelDonker) ? p.donker : p.licht;
  });
}

// ---------------------------------------------------------------------------------------------
// Bewaren op dit toestel: per account, plus de laatst gebruikte keuze. Die laatste is er voor het openen: dan is nog niet
// bekend wie er is ingelogd, en anders zou de app eerst even groen zijn.
// ---------------------------------------------------------------------------------------------
const VOORVOEGSEL = 'thuisplanner-uiterlijk:';
const LAATST = VOORVOEGSEL + 'laatst';
/** De indeling van dit account moet nog naar de server (lib/overzicht-opslag.ts); verdwijnt ook bij uitloggen. */
export const NOG_BEWAREN = VOORVOEGSEL + 'nog:';
/** De laatste keuze op dit toestel, met een eigen kenmerk: zo ziet elk tabblad dat er intussen gekozen is. */
export const LAATSTE_KEUZE = VOORVOEGSEL + 'keuze:';

function lees(sleutel: string): Uiterlijk {
  try { return leesUiterlijk(JSON.parse(globalThis.localStorage?.getItem(sleutel) ?? 'null')); } catch { return UITERLIJK_STANDAARD; }
}
function bewaar(sleutel: string, u: Uiterlijk): void {
  try { globalThis.localStorage?.setItem(sleutel, JSON.stringify(u)); } catch { /* geen opslag: geldt tot het sluiten */ }
}

/** Vóór het eerste beeld (main.tsx): de keuze van de laatste keer op dit toestel. */
export function herstelLaatsteUiterlijk(): void { pasUiterlijkToe(lees(LAATST)); }

/** Bij uitloggen: de keuzes van alle accounts van dit toestel weg, en het inlogscherm weer in de standaard. */
export function vergeetUiterlijk(): void {
  try {
    const ls = globalThis.localStorage;
    Object.keys(ls).filter(k => k.startsWith(VOORVOEGSEL)).forEach(k => ls.removeItem(k));
  } catch { /* niets te wissen */ }
  if (typeof document !== 'undefined') pasUiterlijkToe(UITERLIJK_STANDAARD);
}

export interface UiterlijkToegang {
  uiterlijk: Uiterlijk;
  /** Wordt de keuze op dit toestel bewaard? Niet in de demo. */
  bewaard: boolean;
  /** Staan de indeling en Mijn Vandaag bij het account, dus ook op andere toestellen? */
  opAccount?: boolean;
  /** Geeft de hele nieuwe stand terug. */
  zet: (deel: Partial<Uiterlijk>) => Uiterlijk;
  herstel: () => Uiterlijk;
}

/** account null: de demo, alleen in het geheugen van dit tabblad. aan false (VITE_UITERLIJK uit): er is geen keuze. */
export function useUiterlijk(account: string | null, aan: boolean): UiterlijkToegang | null {
  const begin = () => ({ account, u: aan && account ? lees(VOORVOEGSEL + account) : UITERLIJK_STANDAARD });
  const [stand, zetStand] = useState(begin);
  // Een ander account zonder tussenstap: meteen diens eigen keuze, nooit die van de vorige.
  const huidig = stand.account === account ? stand : begin();
  if (huidig !== stand) zetStand(huidig);
  const { u } = huidig;

  useLayoutEffect(() => {
    if (!aan) return;
    pasUiterlijkToe(u);
    if (account) bewaar(LAATST, u);
  }, [aan, account, u]);

  // Twee wijzigingen vlak na elkaar: de tweede bouwt voort op de eerste, ook als React er nog niet tussen tekende.
  const nu = useRef(u);
  nu.current = u;
  const zetAlles = useCallback((n: Uiterlijk) => {
    nu.current = n;
    if (account) bewaar(VOORVOEGSEL + account, n);
    zetStand({ account, u: n });
    return n;
  }, [account]);

  // Koos je iets in een ander tabblad, dan volgt dit tabblad: een oude stand schrijft zo nooit over een nieuwe heen.
  useEffect(() => {
    if (!aan || !account) return;
    const anders = (e: StorageEvent) => { if (e.key === VOORVOEGSEL + account && e.newValue !== null) zetStand({ account, u: lees(e.key) }); };
    window.addEventListener('storage', anders);
    return () => window.removeEventListener('storage', anders);
  }, [aan, account]);
  return useMemo(() => (aan ? {
    uiterlijk: u, bewaard: account !== null, zet: deel => zetAlles({ ...nu.current, ...deel }), herstel: () => zetAlles(UITERLIJK_STANDAARD),
  } : null), [aan, account, u, zetAlles]);
}
