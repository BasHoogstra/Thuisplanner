// KG-5E licht: één datapad. De schermen lezen `Staat` en roepen `Acties` aan; ze weten niet of de demo (store.ts, alles
// in het geheugen van dit tabblad) of de echte opslag (lokaal/staat.ts, via de sync-module en de server) erachter zit.
//
// Regels:
// - Elke domeinhandeling staat hier één keer, met dezelfde betekenis in de demo en online. Beide kanten zijn met
//   `satisfies Acties` aan dit contract gebonden: een handeling die er aan één kant ontbreekt, is een typefout.
//   Een nieuw domein (Plannen) voegt zijn handelingen hier toe en bouwt ze aan beide kanten; geen tweede datapad.
// - Wat alleen voor de demo bestaat (een andere voorbeelddag kiezen, alles vervangen), staat in `DemoExtra` en bereikt
//   de schermen alleen via `AppContext.demo`. Online is dat er niet, ook niet als lege functie.
// - "Ongedaan maken" is een mogelijkheid, geen belofte: een melding met `ongedaan: true` betekent dat `ongedaan()`
//   precies die wijziging terugdraait. Een handeling die dat (online) niet veilig kan, meldt zonder `ongedaan`; de knop
//   verschijnt dan niet. Zie tests/acties-contract.test.tsx.
import type { Scenario } from '../data/demo';
import type { Gegevens, Groep, Melding } from './store';
import type { Afspraak, Boodschap, Datum, Evenement, EvenementItem, EvenementLijst, Item, NieuweNotitie, Notitie, NotitieDoel, NotitieKoppeling, NotitieRegel, PakDoel, Pakitem, Paklijst, Plan, PlanOnderdeel, Taak, TaakMoment, Vakantie, VakantieKoppeling } from './types';

/**
 * De uitkomst van bewaren vanuit een venster (P1, review PR #54): ok, een versieconflict (iemand anders heeft het intussen
 * aangepast; niets is overschreven) of een andere fout. Een venster blijft bij een conflict open, met wat je invoerde.
 */
export type Opgeslagen = 'ok' | 'conflict' | 'fout';
/** De melding in een venster na een versieconflict. Opnieuw opslaan zet dan bewust jouw waarden door. */
export const CONFLICT_IN_VENSTER = 'Iemand anders heeft dit net aangepast. Je wijzigingen staan er nog: kijk ze na en sla opnieuw op, dan gaan jouw waarden voor.';

/** Na het bewaren van een notitie: de nieuwe versie, waarop de volgende wijziging voortbouwt. */
export interface Bewaard { uitkomst: Opgeslagen; versie?: number }

/** Wat de schermen lezen: de gedeelde gegevens plus wat alleen dit toestel weet (weggeklikt, de melding). */
export interface Staat extends Gegevens {
  /** Weggeklikte meedenk-signalen (alleen op dit toestel). */
  weggeklikt: Set<string>;
  melding: Melding | null;
}

/** Alle domeinhandelingen, in de demo en online. */
export interface Acties {
  // ---- Afspraken, taken en boodschappen ----
  /**
   * Geeft de items terug die NIET veilig zijn: niet bevestigd door de server en ook niet op dit toestel vastgelegd (offline, of
   * geweigerd). Leeg = alles veilig. Wat terugkomt, is zeker niet opgeslagen: de invoer moet dan blijven staan.
   */
  toevoegen: (items: Item[], melding?: string) => Promise<Item[]>;
  /** Met item.versie: de versie van het moment waarop het venster openging (versiecontrole). */
  bijwerken: (item: Item, melding?: string) => Promise<Opgeslagen>;
  /** Afvinken of weer openzetten (taak of boodschap). */
  wissel: (id: string, melding?: string) => void;
  verwijder: (ids: string[], melding?: string) => void;
  /** Geeft de namen terug die niet veilig zijn (zoals bij toevoegen); leeg = klaar. */
  voegBoodschappenToe: (namen: string[], vakantieId?: string, later?: boolean) => Promise<string[]>;
  /** Tussen "Nu te kopen" en "Later nodig". */
  boodschapLater: (b: Boodschap, later: boolean) => void;
  wijzigVoorkomen: (reeksId: string, datum: Datum, afspraak: Afspraak, melding?: string) => Promise<Opgeslagen>;
  verwijderVoorkomen: (reeksId: string, datum: Datum, melding?: string) => void;
  verwijderReeks: (reeksId: string, melding?: string) => void;

  // ---- Meldingen en meedenk-signalen ----
  /** Draait de wijziging van de huidige melding terug; alleen zinvol als die melding `ongedaan` heeft. */
  ongedaan?: () => void;
  wegklikken: (id: string) => void;
  meld: (tekst: string) => void;
  meldingWeg: (id: number) => void;

  // ---- Vakanties (F8) ----
  /** Geeft het id van de nieuwe vakantie (om haar meteen te openen), of null. */
  vakantieToevoegen: (v: Omit<Vakantie, 'id'>) => Promise<string | null>;
  vakantieBijwerken: (v: Vakantie, melding?: string) => Promise<Opgeslagen>;
  vakantieVerwijderen: (v: Vakantie) => void;
  /** false: niet veilig (zie toevoegen), de invoer moet blijven staan. */
  pakitemToevoegen: (vakantieId: string, doel: PakDoel, naam: string) => Promise<boolean>;
  pakitemWissel: (p: Pakitem) => void;
  pakitemBijwerken: (p: Pakitem, wijziging: { naam?: string; doel?: PakDoel }) => Promise<Opgeslagen>;
  pakitemVerwijderen: (p: Pakitem) => void;
  /** lijsten: extra lijsten van de bron die mee moeten (alleen bij iedereen). */
  paklijstOvernemen: (van: string, naar: string, groep: Groep, lijsten?: string[]) => void;
  /** Geeft het id van de nieuwe lijst, of null (een naam die niet kan, geeft een melding). */
  paklijstToevoegen: (vakantieId: string, naam: string) => Promise<string | null>;
  paklijstHernoemen: (l: Paklijst, naam: string) => Promise<Opgeslagen>;
  paklijstVerwijderen: (l: Paklijst) => void;
  vinkjesOpnieuw: (vakantieId: string, groep: Groep) => void;
  boodschapOntkoppelen: (k: VakantieKoppeling, naam: string) => void;
  /** Een afgelopen vakantie tonen (online: haar paklijst ophalen). */
  vakantieOpenen: (id: string) => Promise<void>;
  vakantieSluiten: (id: string) => void;
  /**
   * P7c (B3): de standaard van een vakantie: wanneer haar voorbereidingen zonder datum in de Agenda staan. Eén schrijfactie
   * op de vakantie (alle taken die de standaard volgen, gaan tegelijk mee), met "Ongedaan maken" (één schrijfactie terug).
   */
  vakantieStandaardZetten: (v: Vakantie, moment: TaakMoment, melding: string) => void;
  /**
   * P7c (B3, "Ook op de standaard zetten"): de eigen afwijking van deze taken leegmaken, zodat ze de vakantie weer volgen.
   * Online een schrijfactie per taak, met versiecontrole: een conflict laat die taak ongemoeid en wordt gemeld.
   */
  takenOpStandaardZetten: (taken: Taak[], melding: string) => void;

  // ---- Plannen (besluit 18). De taken van een plan zijn gewone items (toevoegen, bijwerken, wissel). ----
  /** Geeft het id van het nieuwe plan (om het meteen te openen), of null. */
  planToevoegen: (p: Omit<Plan, 'id'>) => Promise<string | null>;
  planBijwerken: (p: Plan, melding?: string) => Promise<Opgeslagen>;
  /** metTaken: ook de taken weg (anders blijven ze als losse taken). */
  planVerwijderen: (p: Plan, metTaken: boolean) => void;
  /** Geeft het id van het nieuwe onderdeel, of null. */
  onderdeelToevoegen: (planId: string, naam: string) => Promise<string | null>;
  onderdeelHernoemen: (o: PlanOnderdeel, naam: string) => Promise<Opgeslagen>;
  onderdeelVerplaatsen: (o: PlanOnderdeel, richting: -1 | 1) => void;
  onderdeelVerwijderen: (o: PlanOnderdeel) => void;

  // ---- Evenementen V1. De items zijn geen taken: ze staan niet in het Overzicht of de Agenda. ----
  /** Geeft het id van het nieuwe evenement (om het meteen te openen), of null. */
  evenementToevoegen: (e: Omit<Evenement, 'id'>) => Promise<string | null>;
  /** Naam, datum en omschrijving, met de versie van het moment waarop het venster openging. */
  evenementBijwerken: (e: Evenement, melding?: string) => Promise<Opgeslagen>;
  /** Archiveren (true) of weer actief maken (false), met "Ongedaan maken". */
  evenementArchiveren: (e: Evenement, archief: boolean) => void;
  /** Het evenement met zijn lijsten weg, met "Ongedaan maken". */
  evenementVerwijderen: (e: Evenement) => void;
  /** Geeft het id van de nieuwe lijst, of null. */
  evenementLijstToevoegen: (evenementId: string, naam: string, deadline: Datum | null) => Promise<string | null>;
  /** Naam en deadline. */
  evenementLijstBijwerken: (l: EvenementLijst, melding?: string) => Promise<Opgeslagen>;
  evenementLijstVerwijderen: (l: EvenementLijst) => void;
  /** Geeft 'ok' of 'fout'; bij 'fout' zet het scherm de tekst terug (review PR #103). */
  evenementItemToevoegen: (l: EvenementLijst, naam: string) => Promise<Opgeslagen>;
  evenementItemHernoemen: (i: EvenementItem, naam: string) => Promise<Opgeslagen>;
  /** Afvinken of heropenen (de gewenste stand is het tegendeel van wat je ziet); direct, zonder venster. */
  evenementItemAfvinken: (i: EvenementItem) => void;
  evenementItemVerwijderen: (i: EvenementItem) => void;

  // ---- Notities (besluit 22). Een regel is geen taak en geen boodschap. ----
  /** Geeft het id van de nieuwe notitie (om haar meteen te openen), of null: dan is niets opgeslagen. */
  notitieToevoegen: (n: NieuweNotitie) => Promise<string | null>;
  /** Titel, tekst en zichtbaarheid; n.versie is de versie waarop de wijziging is gebaseerd (conflict: niets overschreven). */
  notitieBijwerken: (n: Notitie) => Promise<Bewaard>;
  notitieVerwijderen: (n: Notitie) => void;
  notitieTerugzetten: (n: Notitie) => void;
  /** false: niet opgeslagen (de invoer blijft staan). */
  notitieRegelsToevoegen: (notitieId: string, namen: string[]) => Promise<boolean>;
  notitieRegelWissel: (r: NotitieRegel) => void;
  notitieRegelHernoemen: (r: NotitieRegel, naam: string) => Promise<Opgeslagen>;
  notitieRegelVerwijderen: (r: NotitieRegel) => void;
  notitieKoppelen: (notitieId: string, doel: NotitieDoel) => void;
  notitieOntkoppelen: (k: NotitieKoppeling) => void;
  /** Persoonlijk: verandert niets voor anderen. */
  notitiePinnen: (n: Notitie, vast: boolean) => void;
}

/** Alleen in de demo: voorbeelddagen kiezen en alles vervangen. Nooit online. */
export interface DemoExtra {
  scenario: Scenario;
  kiesScenario: (scenario: Scenario, melding: string) => void;
  vervangAlles: (items: Item[], melding?: string) => void;
}
