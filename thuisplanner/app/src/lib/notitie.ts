// Notities (besluit 22): pure hulpfuncties voor de schermen, de demo en de online opslag.
import { MislukteInvoer } from './mislukte-invoer';
import type { Notitie, NotitieDoel, NotitieKoppeling, NotitieRegel } from './types';

export const MAX_TITEL = 100;
export const MAX_TEKST = 4000;
export const MAX_REGEL = 200;
export const MAX_REGELS = 200;
export const HINT = 'Zet hier geen wachtwoorden, pincodes of BSN in.';

/** Notities staan aan: altijd in de demo; in lokaal en online alleen met VITE_NOTITIES=aan (en migratie 20261213120000). */
export const notitiesAan = (app: { lokaal?: { notities?: boolean } }): boolean => !app.lokaal || !!app.lokaal.notities;

/** Meerdere regels tegelijk: op nieuwe regels en komma's (niet op "en"); een komma in een getal blijft staan. */
export function splitRegels(invoer: string): string[] {
  return invoer.split(/\n|;|,(?!\d)/).map(x => x.trim().replace(/\s+/g, ' ').slice(0, MAX_REGEL)).filter(Boolean);
}

export const sleutel = (naam: string) => naam.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nl');

export const regelsVan = (regels: NotitieRegel[], notitieId: string): NotitieRegel[] =>
  regels.filter(r => r.notitieId === notitieId).sort((a, b) => a.volgorde - b.volgorde);

export const zelfdeDoel = (a: NotitieDoel, b: NotitieDoel): boolean =>
  a.soort === b.soort && (a.soort === 'boodschappen' || a.id === (b as { id: string }).id);

/** Niet verwijderde notities: eerst vastgepind, daarna laatst gewijzigd. */
export function sorteerNotities(notities: Notitie[]): Notitie[] {
  return notities.filter(n => !n.verwijderdOp)
    .sort((a, b) => Number(b.vastgepind) - Number(a.vastgepind) || (a.gewijzigd < b.gewijzigd ? 1 : a.gewijzigd > b.gewijzigd ? -1 : 0));
}

export function gekoppeldAan(notities: Notitie[], koppelingen: NotitieKoppeling[], doel: NotitieDoel): { notitie: Notitie; koppeling: NotitieKoppeling }[] {
  return sorteerNotities(notities).flatMap(notitie => {
    const koppeling = koppelingen.find(k => k.notitieId === notitie.id && zelfdeDoel(k.doel, doel));
    return koppeling ? [{ notitie, koppeling }] : [];
  });
}

/** De tweede regel in een lijst: de stand van de afvinklijst, anders het begin van de tekst. */
export function samenvatting(n: Notitie, regels: NotitieRegel[]): string {
  const r = regelsVan(regels, n.id);
  if (r.length) return `${r.filter(x => x.afgevinkt).length} van ${r.length} afgevinkt`;
  return n.tekst.trim().split('\n')[0]?.slice(0, 80) ?? '';
}

export const aantalOpen = (regels: NotitieRegel[], notitieId: string): number => regels.filter(r => r.notitieId === notitieId && !r.afgevinkt).length;

export interface NotitieZin { titel: string; regels: string[] }

const hoofdletter = (s: string) => (s ? s[0].toLocaleUpperCase('nl') + s.slice(1) : s);
const titelVan = (s: string) => hoofdletter(s.trim().replace(/\s+/g, ' ')).slice(0, MAX_TITEL);

/**
 * De centrale +: wat wordt de notitie? Los van lib/zin.ts, zodat gewone zinnen niets veranderen. Alleen op een uitdrukkelijk
 * signaal: de zin begint met "notitie" en een dubbele punt ("notitie kerstdorp: kerk, molen"), of `gekozen` (de soort
 * Notitie, of de + op het scherm Notities). "Notitie maken voor school" is dus geen notitie maar een gewone zin.
 */
export function begrijpNotitie(tekst: string, gekozen: boolean): NotitieZin | null {
  // Een dubbele punt in een tijd (19:30) telt niet.
  const met = /^\s*notitie(?![\p{L}\d-])([^:]*):(?!\d\d)([\s\S]*)$/iu.exec(tekst);
  if (!met && !gekozen) return null;
  const deel = /:(?!\d\d)/.exec(tekst);
  const voor = met ? met[1] : deel ? tekst.slice(0, deel.index).replace(/^\s*notitie(?![\p{L}\d-])/iu, '') : tekst.replace(/^\s*notitie\s*$/i, '');
  const na = met ? met[2] : deel ? tekst.slice(deel.index + 1) : '';
  // "notitie: bel de tandarts": dan is dat de titel, geen lijstje.
  if (!voor.trim()) return { titel: titelVan(na), regels: [] };
  return { titel: titelVan(voor), regels: splitRegels(na).slice(0, MAX_REGELS) };
}

/** Moet de editor de stand van de server overnemen? Een nieuwere versie, of dezelfde versie met andere inhoud. */
export function overnemen(concept: Pick<Notitie, 'titel' | 'tekst' | 'zichtbaarheid'>, versie: number | undefined,
  n: Pick<Notitie, 'titel' | 'tekst' | 'zichtbaarheid' | 'versie'>): boolean {
  const nieuw = n.versie ?? 0, eigen = versie ?? 0;
  if (nieuw !== eigen) return nieuw > eigen;
  return n.titel.trim() !== concept.titel.trim() || n.tekst.trim() !== concept.tekst.trim() || n.zichtbaarheid !== concept.zichtbaarheid;
}

/**
 * Wat nog niet is opgeslagen, buiten de schermen: een concept dat niet kon worden bewaard terwijl je wegging, en regels die
 * niet zijn toegevoegd. Alleen in het werkgeheugen van deze sessie (nooit op het toestel), en leeg bij een ander lid, een ander
 * huishouden of uitloggen: een privénotitie blijft dus niet achter voor een volgend account.
 */
export interface NotitieGeheugen {
  van: string;
  concepten: Map<string, { concept: { titel: string; tekst: string; zichtbaarheid: Notitie['zichtbaarheid'] }; versie: number | undefined; status: 'conflict' | 'fout' }>;
  /** Ook voor items van Evenementen: de plek zegt van welke notitie of lijst (lib/mislukte-invoer.ts). */
  mislukt: MislukteInvoer;
  /** Editors met een opslagactie onderweg: een nieuwe pagina voor dezelfde notitie sluit daarop aan (lib/notitie-editor.ts). */
  editors: Map<string, unknown>;
}
export function geheugenVoor(huidig: NotitieGeheugen | null, van: string): NotitieGeheugen {
  return huidig && huidig.van === van ? huidig : { van, concepten: new Map(), mislukt: new MislukteInvoer(), editors: new Map() };
}
