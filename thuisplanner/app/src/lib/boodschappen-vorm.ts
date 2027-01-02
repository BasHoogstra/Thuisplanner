// Mijn boodschappen (Boodschappen Designlab, variant D; 30 december 2026): welke onderdelen iemand ziet, in welke vorm en in
// welke volgorde. Alleen de eigen weergave; de lijst zelf is voor iedereen dezelfde. Pure regels.
import { categorieVolgorde, type CategorieSleutel } from './categorie';

export type MijnVorm = 'compact' | 'kaarten' | 'tegels';
/** Onderdelen die aan of uit kunnen. Verbergen is niet verwijderen: het blijft met één tik bereikbaar. */
export type MijnDeel = 'snel' | 'voortgang' | 'later' | 'gehaald';
export interface MijnBoodschappen extends Record<MijnDeel, boolean> {
  vorm: MijnVorm;
  /** Voor later boven Nu nodig. */
  laterEerst: boolean;
  /** Alle categorieën, elk één keer. */
  volgorde: readonly CategorieSleutel[];
}

export const MIJN_VORMEN: { id: MijnVorm; naam: string }[] = [
  { id: 'compact', naam: 'Compact' }, { id: 'kaarten', naam: 'Kaarten' }, { id: 'tegels', naam: 'Tegels' },
];
export const MIJN_DELEN: { id: MijnDeel; naam: string }[] = [
  { id: 'snel', naam: 'Snel toevoegen' }, { id: 'voortgang', naam: 'Winkelvoortgang' },
  { id: 'later', naam: 'Voor later' }, { id: 'gehaald', naam: 'Gehaalde producten' },
];

const VASTE_VOLGORDE: readonly CategorieSleutel[] = categorieVolgorde().map(c => c.sleutel);
export const MIJN_BOODSCHAPPEN_STANDAARD: MijnBoodschappen = Object.freeze({
  vorm: 'kaarten', snel: true, voortgang: true, later: true, gehaald: false, laterEerst: false, volgorde: VASTE_VOLGORDE,
});

/** Wat er bewaard is → een geldige indeling. Onbekend valt weg; een categorie die er nog niet in stond, komt achteraan. */
export function leesMijnBoodschappen(ruw: unknown): MijnBoodschappen {
  const s = MIJN_BOODSCHAPPEN_STANDAARD;
  if (!ruw || typeof ruw !== 'object') return s;
  const o = ruw as Record<string, unknown>;
  const aan = (k: MijnDeel | 'laterEerst') => (typeof o[k] === 'boolean' ? o[k] as boolean : s[k]);
  const eigen = Array.isArray(o.volgorde) ? [...new Set(o.volgorde as CategorieSleutel[])].filter(c => VASTE_VOLGORDE.includes(c)) : [];
  return {
    vorm: MIJN_VORMEN.find(v => v.id === o.vorm)?.id ?? s.vorm,
    snel: aan('snel'), voortgang: aan('voortgang'), later: aan('later'), gehaald: aan('gehaald'), laterEerst: aan('laterEerst'),
    volgorde: [...eigen, ...VASTE_VOLGORDE.filter(c => !eigen.includes(c))],
  };
}

export const isMijnBoodschappenStandaard = (m: MijnBoodschappen): boolean =>
  (Object.keys(MIJN_BOODSCHAPPEN_STANDAARD) as (keyof MijnBoodschappen)[]).every(k => String(m[k]) === String(MIJN_BOODSCHAPPEN_STANDAARD[k]));

/** Een categorie één plek omhoog (-1) of omlaag (1); aan de rand verandert er niets. */
export function schuifCategorie(volgorde: readonly CategorieSleutel[], c: CategorieSleutel, stap: -1 | 1): CategorieSleutel[] {
  const uit = [...volgorde], van = uit.indexOf(c), naar = van + stap;
  if (van < 0 || naar < 0 || naar >= uit.length) return uit;
  [uit[van], uit[naar]] = [uit[naar], uit[van]];
  return uit;
}
