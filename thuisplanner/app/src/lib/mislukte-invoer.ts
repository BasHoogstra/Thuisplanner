/** Eén invoer die niet is opgeslagen. `nr`: de volgorde van invoeren, ook als de antwoorden anders binnenkomen. */
export interface Mislukt { nr: number; namen: string[] }
const GEEN: Mislukt[] = [];

/**
 * Mislukte invoer buiten de schermen, per plek (een notitie, een lijst): wie wegnavigeert, vindt alles terug. Elke invoer blijft
 * apart en ongewijzigd, want opnieuw proberen met precies dezelfde invoer houdt dezelfde UUID (niets dubbel).
 */
export class MislukteInvoer {
  private teller = 0;
  private readonly plekken = new Map<string, Mislukt[]>();
  private readonly luisteraars = new Set<() => void>();

  volgendNr() { return ++this.teller; }
  van = (plek: string): Mislukt[] => this.plekken.get(plek) ?? GEEN;
  /** Staat er nog ergens invoer die niet is opgeslagen? */
  heeftIets() { return this.plekken.size > 0; }
  voeg(plek: string, m: Mislukt) { this.zet(plek, [...this.van(plek), m].sort((a, b) => a.nr - b.nr)); }
  /** Haalt alles van deze plek weg (opnieuw proberen of laten vallen). */
  neem(plek: string): Mislukt[] { const m = this.van(plek); this.zet(plek, GEEN); return m; }
  abonneer = (f: () => void) => { this.luisteraars.add(f); return () => { this.luisteraars.delete(f); }; };

  private zet(plek: string, m: Mislukt[]) {
    if (m.length) this.plekken.set(plek, m); else this.plekken.delete(plek);
    for (const f of this.luisteraars) f();
  }
}
