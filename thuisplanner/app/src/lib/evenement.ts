// Evenementen V1 (docs/thuisplanner-evenementen.md): pure hulpfuncties voor het scherm en de Agenda. Los getest
// (tests/evenementen.test.tsx). Een evenement is gedeeld binnen het huishouden; de items zijn geen taken en staan dus
// nooit in het Overzicht of als taak in de Agenda. Alleen het evenement zelf staat (als dagregel) in de Agenda.
import { dagLabel, verschilInDagen } from './datum';
import type { Datum, Evenement, EvenementItem, EvenementLijst } from './types';
import type { Scherm } from './context';

/** Evenementen staat aan: altijd in de demo; in lokaal, staging en bèta alleen met de schakelaar VITE_EVENEMENTEN (en migratie 20261211120000). */
export const evenementenAan = (app: { lokaal?: { evenementen?: boolean } }): boolean => !app.lokaal || !!app.lokaal.evenementen;

/** Zonder Evenementen valt het scherm Evenementen terug op Vandaag (geen route ernaartoe). */
export function evenementSchermVoor(scherm: Scherm, aan: boolean): Scherm {
  return !aan && scherm === 'evenementen' ? 'vandaag' : scherm;
}

export interface Telling { klaar: number; totaal: number }

export function telItems(items: readonly EvenementItem[]): Telling {
  return { klaar: items.filter(i => i.klaar).length, totaal: items.length };
}

/** De lijsten van één evenement, op volgorde (dan op naam, voor een vaste volgorde op elk toestel). */
export function lijstenVan(lijsten: readonly EvenementLijst[], evenementId: string): EvenementLijst[] {
  return lijsten.filter(l => l.evenementId === evenementId).sort((a, b) => a.volgorde - b.volgorde || a.naam.localeCompare(b.naam, 'nl'));
}

/** De items van één lijst, in de volgorde waarin ze zijn toegevoegd (de server en de demo leveren ze zo aan). */
export function itemsVan(items: readonly EvenementItem[], lijstId: string): EvenementItem[] {
  return items.filter(i => i.lijstId === lijstId);
}

/** De voortgang van het hele evenement: alle items van zijn (bestaande) lijsten samen. */
export function voortgangEvenement(e: Evenement, lijsten: readonly EvenementLijst[], items: readonly EvenementItem[]): Telling {
  const ids = new Set(lijstenVan(lijsten, e.id).map(l => l.id));
  return telItems(items.filter(i => ids.has(i.lijstId)));
}

/** Actief eerst op datum (dichtstbij eerst), gearchiveerd los. */
export function verdeelEvenementen(evenementen: readonly Evenement[]): { actief: Evenement[]; archief: Evenement[] } {
  const opDatum = (a: Evenement, b: Evenement) => a.datum.localeCompare(b.datum) || a.naam.localeCompare(b.naam, 'nl');
  return {
    actief: evenementen.filter(e => !e.gearchiveerdOp).sort(opDatum),
    archief: evenementen.filter(e => e.gearchiveerdOp).sort((a, b) => -opDatum(a, b)),
  };
}

/** "Over 9 dagen", "Morgen", "Vandaag", "3 dagen geleden". */
export function aftelTekst(datum: Datum, vandaag: Datum): string {
  const n = verschilInDagen(vandaag, datum);
  if (n === 0) return 'Vandaag';
  if (n === 1) return 'Morgen';
  if (n > 1) return `Over ${n} dagen`;
  if (n === -1) return 'Gisteren';
  return `${-n} dagen geleden`;
}

/** De deadline van een lijst in woorden; te laat alleen als er nog iets open staat. */
export function deadlineTekst(l: EvenementLijst, t: Telling, vandaag: Datum): { tekst: string; teLaat: boolean } | null {
  if (!l.deadline) return null;
  const teLaat = l.deadline < vandaag && t.klaar < t.totaal;
  const dag = dagLabel(l.deadline, vandaag);
  return { tekst: `Uiterlijk ${dag.charAt(0).toLowerCase() + dag.slice(1)}`, teLaat };
}

/** De evenementen op één dag in de Agenda: alleen actieve (een gearchiveerd evenement is afgesloten). */
export function evenementenOp(evenementen: readonly Evenement[], datum: Datum): Evenement[] {
  return evenementen.filter(e => !e.gearchiveerdOp && e.datum === datum);
}
