// Uiterlijk (UX-upgrade 2027, stap 1): licht of donker, en het kleurenpalet. Alleen de eigen weergave, per account en
// voorlopig alleen op dit toestel: er is geen databasewijziging. Bewaren bij het account komt later, met een migratie.
//
// De keuze staat als data-theme en data-palet op <html>; de kleuren staan in ontwerp/tokens.css en styles/uiterlijk.css.
// Componenten weten niet welk palet geldt. Zonder keuze staat er niets op <html> en is alles zoals altijd.
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';

export type Modus = 'toestel' | 'licht' | 'donker';
export type Palet = 'groen' | 'bordeaux' | 'blauw';
export interface Uiterlijk { modus: Modus; palet: Palet }

export const MODI: { id: Modus; naam: string; sub?: string }[] = [
  { id: 'toestel', naam: 'Volgt je toestel', sub: 'Donker als je telefoon of computer donker staat' },
  { id: 'licht', naam: 'Licht' },
  { id: 'donker', naam: 'Donker' },
];

/** licht en donker: de achtergrond (--bg), voor de statusbalk van de telefoon; accent: voor het kleurstaal. */
export const PALETTEN: { id: Palet; naam: string; sub?: string; licht: string; donker: string; accent: string }[] = [
  { id: 'groen', naam: 'Groen', sub: 'De standaard', licht: '#f2f4f1', donker: '#121614', accent: '#245c4c' },
  { id: 'bordeaux', naam: 'Bordeaux', licht: '#faf4e9', donker: '#2a1923', accent: '#812b50' },
  { id: 'blauw', naam: 'Blauw', licht: '#edf3ff', donker: '#142348', accent: '#2851c7' },
];

export const UITERLIJK_STANDAARD: Uiterlijk = Object.freeze({ modus: 'toestel', palet: 'groen' });

export const isStandaardUiterlijk = (u: Uiterlijk): boolean =>
  u.modus === UITERLIJK_STANDAARD.modus && u.palet === UITERLIJK_STANDAARD.palet;

/** Wat er bewaard is → een geldige keuze. Onbekend of ongeldig = de standaard. */
export function leesUiterlijk(ruw: unknown): Uiterlijk {
  const o = ruw && typeof ruw === 'object' ? (ruw as Record<string, unknown>) : {};
  return {
    modus: MODI.find(m => m.id === o.modus)?.id ?? UITERLIJK_STANDAARD.modus,
    palet: PALETTEN.find(p => p.id === o.palet)?.id ?? UITERLIJK_STANDAARD.palet,
  };
}

/** Zet de keuze op de pagina, ook voor de kleur van de statusbalk (theme-color in index.html). */
export function pasUiterlijkToe({ modus, palet }: Uiterlijk): void {
  const el = document.documentElement;
  if (modus === 'toestel') el.removeAttribute('data-theme'); else el.setAttribute('data-theme', modus === 'licht' ? 'light' : 'dark');
  if (palet === 'groen') el.removeAttribute('data-palet'); else el.setAttribute('data-palet', palet);
  const p = PALETTEN.find(x => x.id === palet)!;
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
  zet: (deel: Partial<Uiterlijk>) => void;
  herstel: () => void;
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

  const zetAlles = useCallback((n: Uiterlijk) => {
    if (account) bewaar(VOORVOEGSEL + account, n);
    zetStand({ account, u: n });
  }, [account]);
  return useMemo(() => (aan ? {
    uiterlijk: u, bewaard: account !== null, zet: deel => zetAlles({ ...u, ...deel }), herstel: () => zetAlles(UITERLIJK_STANDAARD),
  } : null), [aan, account, u, zetAlles]);
}
