import type { Bewaard } from './acties';
import { overnemen, type NotitieGeheugen } from './notitie';
import type { Notitie } from './types';

// De toestandsmachine achter de notitiepagina (besluit 22): titel en tekst bewaren zichzelf, zonder React, zodat elke
// overgang te toetsen is. Eén regel is leidend: wat de gebruiker typte gaat nooit verloren. Staat het concept niet op de
// server, dan staat het in het geheugen (zie NotitieGeheugen), en dat geheugen volgt de editor bij ELKE wijziging zolang
// het concept geblokkeerd is. Wegnavigeren en terugkomen geeft dus precies de stand van het scherm terug.

export type EditorStatus = 'bewaard' | 'wacht' | 'conflict' | 'fout';
export type Concept = { titel: string; tekst: string; zichtbaarheid: Notitie['zichtbaarheid'] };
export type Opslaan = (concept: Concept, versie: number | undefined) => Promise<Bewaard>;
type Server = Pick<Notitie, 'titel' | 'tekst' | 'zichtbaarheid' | 'versie'>;

const van = (n: Server): Concept => ({ titel: n.titel, tekst: n.tekst, zichtbaarheid: n.zichtbaarheid });

export class NotitieEditor {
  concept: Concept;
  status: EditorStatus;
  versie: number | undefined;
  /** Er is een wijziging die de server nog niet heeft. */
  vuil: boolean;
  /** Een opslagactie loopt. */
  bezig = false;
  /** Mislukt (fout of conflict): niet vanzelf opnieuw, de gebruiker kiest. */
  geblokkeerd: boolean;

  /**
   * De editor voor deze notitie: loopt er nog een opslagactie van een vorige pagina, dan sluit de nieuwe pagina daarop aan
   * (anders zou een later mislukt antwoord een verouderd concept in het geheugen zetten). Anders een nieuwe, uit het
   * geheugen of de serverstand.
   */
  static voor(geheugen: NotitieGeheugen, id: string, n: Server, opslaan: Opslaan, opVeranderd: () => void): NotitieEditor {
    const lopend = geheugen.editors.get(id) as NotitieEditor | undefined;
    if (lopend?.bezig) { lopend.opslaan = opslaan; lopend.opVeranderd = opVeranderd; return lopend; }
    return new NotitieEditor(id, n, geheugen, opslaan, opVeranderd);
  }

  constructor(private id: string, n: Server, private owner: NotitieGeheugen, public opslaan: Opslaan,
    public opVeranderd: () => void = () => {}) {
    const geheugen = owner.concepten;
    const bewaard = geheugen.get(id);
    this.concept = bewaard ? { ...bewaard.concept } : van(n);
    this.status = bewaard?.status ?? 'bewaard';
    this.versie = bewaard ? bewaard.versie : n.versie;
    this.vuil = !!bewaard;
    this.geblokkeerd = !!bewaard;
  }

  private get geheugen() { return this.owner.concepten; }

  private zetStatus(s: EditorStatus) { this.status = s; this.opVeranderd(); }

  /** Het geheugen is een afspiegeling van de editor, zolang er een geblokkeerd concept is. */
  private spiegel() {
    if (this.geblokkeerd && (this.status === 'conflict' || this.status === 'fout')) {
      this.geheugen.set(this.id, { concept: { ...this.concept }, versie: this.versie, status: this.status });
    } else this.geheugen.delete(this.id);
  }

  wijzig(deel: Partial<Concept>) {
    this.concept = { ...this.concept, ...deel };
    this.vuil = true;
    if (this.geblokkeerd) this.spiegel();
    else this.status = 'wacht';
    this.opVeranderd();
  }

  async bewaar(): Promise<void> {
    if (!this.vuil || this.bezig || this.geblokkeerd) return;
    const nu = { ...this.concept };
    this.bezig = true;
    this.owner.editors.set(this.id, this);
    this.vuil = false;
    let uit: Bewaard;
    try { uit = await this.opslaan(nu, this.versie); } catch { uit = { uitkomst: 'fout' }; }
    this.bezig = false;
    this.owner.editors.delete(this.id);
    if (uit.uitkomst === 'ok') {
      this.versie = uit.versie ?? this.versie;
      if (this.vuil) { this.opVeranderd(); return void this.bewaar(); }   // intussen verder getypt
      this.geheugen.delete(this.id);
      this.zetStatus('bewaard');
    } else {
      this.vuil = true;
      this.geblokkeerd = true;
      this.status = uit.uitkomst === 'conflict' ? 'conflict' : 'fout';
      this.spiegel();   // ook als het scherm al weg is, en met alles wat er intussen bij is getypt
      this.opVeranderd();
    }
  }

  /** "Mijn tekst bewaren" / "Opnieuw proberen". Na een conflict bouwt je tekst voort op de nieuwste serverversie; na een gewone
   *  fout blijft de oude versie, zodat een wijziging van een ander niet stil wordt overschreven. */
  mijnBewaren(server: Server): Promise<void> {
    if (this.status === 'conflict') this.versie = server.versie;
    this.geblokkeerd = false;
    this.geheugen.delete(this.id);
    this.zetStatus('wacht');
    return this.bewaar();
  }

  /** "Die van de ander tonen": je eigen concept vervalt. */
  andereTonen(server: Server) {
    this.versie = server.versie;
    this.concept = van(server);
    this.vuil = false;
    this.geblokkeerd = false;
    this.geheugen.delete(this.id);
    this.zetStatus('bewaard');
  }

  /** De serverstand veranderde (een ander, of het eigen antwoord): overnemen als er niets openstaat. */
  neemOver(server: Server): boolean {
    if (this.vuil || this.bezig || !overnemen(this.concept, this.versie, server)) return false;
    this.versie = server.versie;
    this.concept = van(server);
    this.opVeranderd();
    return true;
  }

  /** Het scherm wordt verlaten: nog openstaande wijzigingen worden nu bewaard (een geblokkeerd concept staat al in het geheugen). */
  weg(): Promise<void> { return this.bewaar(); }
}
