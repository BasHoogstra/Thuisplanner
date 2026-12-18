// Prototypemodel voor KG-2. Volgt de begrippen uit KG-1 (thuisplanner/supabase): een lid is niet hetzelfde
// als een account, kinderen zijn leden zonder account, en zichtbaarheid hoort bij het item.
// Dit is géén databasecontract. In de lokale Supabase-modus zet src/lib/lokaal/omzetten.ts de rijen van
// de server om naar deze typen (en terug).

import type { Herhaalregel } from './herhaalregel';

export type LidId = string;

export interface Lid {
  id: LidId;
  naam: string;
  soort: 'volwassene' | 'kind';
  kleur: string;
  heeftAccount: boolean;
}

export interface Huishouden {
  naam: string;
  leden: Lid[];
  /** Het lid dat in deze demo "ingelogd" is. */
  ik: LidId;
}

/** ISO-datum zonder tijd, bijvoorbeeld 2026-10-10. */
export type Datum = string;

/**
 * Alleen in de lokale Supabase-modus: de versie van de rij (voor versiecontrole bij bewaren) en, voor een
 * toevoeging die de server nog niet bevestigde, de staat ervan (zie de sync-module).
 */
export interface SyncVelden {
  versie?: number;
  sync?: 'wachtend' | 'onzeker' | 'geweigerd' | 'zonder-inhoud';
}
/** Tijd als HH:MM. */
export type Tijd = string;

export interface Afspraak extends SyncVelden {
  id: string;
  soort: 'afspraak';
  datum: Datum;
  start?: Tijd;
  eind?: Tijd;
  /** Leden voor wie de afspraak is. Leeg betekent: het hele huishouden. */
  wie: LidId[];
  eigenaar: LidId;
  zichtbaarheid: 'huishouden' | 'prive';
  /**
   * Een privé-afspraak van een ander komt (later: van de server) alleen als "bezet" binnen,
   * zonder titel of plek. De demo bootst dat na door die velden hier al weg te laten.
   */
  titel?: string;
  plek?: string;
  /** Wat er de dag ervoor klaar moet staan; voedt het ene rustige meedenk-signaal. */
  voorbereiding?: string;
  /**
   * Velden die het venster (nog) niet toont, maar die bij aanpassen nooit verloren mogen gaan: notities en,
   * bij een meerdaagse afspraak, de laatste dag (alleen als die na `datum` ligt). In de demo ongebruikt.
   */
  notities?: string;
  eindDatum?: Datum;
  /** Alleen op de eerste afspraak van een reeks: hoe hij terugkomt. Voorkomens worden berekend, niet opgeslagen. */
  herhaling?: Herhaling;
  /** Bij één losgemaakt voorkomen van een reeks: de reeks en de datum waarop het oorspronkelijk viel. */
  reeksId?: string;
  origineleDatum?: Datum;
  /** Alleen op een berekend voorkomen (nooit opgeslagen): het id van de reeks waar het uit komt. */
  voorkomenVan?: string;
}

export type Frequentie = 'dagelijks' | 'wekelijks' | 'maandelijks' | 'jaarlijks';

export interface Herhaling {
  freq: Frequentie;
  /** Laatste dag waarop de reeks nog mag voorkomen (inclusief). Leeg = zonder einde. */
  tot?: Datum | null;
  /** Datums waarop de reeks níet voorkomt: verwijderd of losgemaakt. */
  uitzonderingen?: Datum[];
}

export interface Taak extends SyncVelden {
  id: string;
  soort: 'taak';
  titel: string;
  /** Null betekent: geen datum ("ooit"). */
  datum: Datum | null;
  voor: LidId | null;
  /** Besluit 18: de andere verantwoordelijken (alleen demo). Leeg: niemand anders. Ontbreekt het veld: niet gewijzigd. Eén gedeeld vinkje. */
  ookVoor?: LidId[];
  klaar: boolean;
  /** Wanneer de taak is afgevinkt; zo kan Vandaag "afgerond vandaag" tonen en weer openzetten. */
  klaarOp?: Datum | null;
  /** F8: de vakantie waarvoor dit een voorbereiding is. Ontbreekt het veld, dan blijft een bestaande koppeling staan. */
  vakantieId?: string | null;
  /** Mijn spullen: het spul waar deze taak bij hoort (onderhoud, garantie). Ontbreekt het veld, dan blijft de koppeling staan. */
  spulId?: string | null;
  /** Besluit 18: het plan waar deze taak bij hoort (alleen demo). Ontbreekt het veld, dan blijft een bestaande koppeling staan. */
  planId?: string | null;
  /** Het onderdeel binnen dat plan (optioneel). Ontbreekt het veld, dan blijft een bestaande keuze staan. */
  onderdeelId?: string | null;
  /** "Bezig" (alleen zinvol zolang klaar false is). Afgerond blijft alleen klaar: er is geen los statusveld. */
  bezig?: boolean;
  /**
   * P7c: vanaf wanneer deze voorbereiding zonder datum in de Agenda en op het Overzicht staat, als afwijking van de
   * vakantie. null: volg de vakantie. Ontbreekt het veld, dan is het niet gewijzigd en blijft de bestaande keuze staan.
   */
  inAgenda?: TaakMoment | null;
  /** Alleen op een berekende keer van een herhalende taak (nooit opgeslagen): het id van de reeks. Het eigen id is "reeks@datum". */
  voorkomenVan?: string;
  /** Alleen op een losgemaakte keer ("alleen deze" gewijzigd): de reeks waar hij uit komt. */
  reeksId?: string;
}

/** Wat er met één keer van een herhalende taak is gebeurd. Geen regel betekent: open. */
export interface KeerAfwijking {
  datum: Datum;
  /** overgeslagen: "alleen deze" verwijderd; losgemaakt: "alleen deze" gewijzigd, die keer is nu een gewone taak. */
  staat: 'open' | 'gedaan' | 'overgeslagen' | 'losgemaakt';
  klaarOp?: Datum | null;
  /** De server heeft deze stand nog niet bevestigd. */
  wachtend?: boolean;
}

/**
 * Een herhalende taak (besluit 15): één keer opgeslagen, de keren worden berekend (lib/taakreeks.ts). Een eigen soort, zodat
 * een lijst met taken nooit de reeks zelf toont, alleen haar keren.
 */
export interface HerhaalTaak extends SyncVelden {
  id: string;
  soort: 'taakreeks';
  titel: string;
  /** De eerste keer. */
  datum: Datum;
  voor: LidId | null;
  ookVoor?: LidId[];
  spulId?: string | null;
  regel: Herhaalregel;
  afwijkingen: KeerAfwijking[];
  /** De dag waarop de keren zijn berekend (metKeren); zo weet een dagweergave wat gemist is. */
  vandaag?: Datum;
}

export interface Boodschap extends SyncVelden {
  id: string;
  soort: 'boodschap';
  naam: string;
  afgevinkt: boolean;
  /** "Later nodig": nog niet direct te kopen (bijvoorbeeld voor een vakantie). Ontbreekt: nu te kopen. */
  later?: boolean;
}

export type Item = Afspraak | Taak | Boodschap | HerhaalTaak;

/** Besluit 18: een plan (alleen demo). Voortgang en stand worden berekend (lib/plan.ts), nooit opgeslagen. */
export interface Plan extends SyncVelden {
  id: string;
  titel: string;
  omschrijving?: string;
  einddatum: Datum | null;
  /** Leden die het oppakken. Leeg betekent: het hele huishouden. */
  wie: LidId[];
  afgerondOp?: Datum | null;
}

/** Een optioneel onderdeel van een plan, bijvoorbeeld Voorbereiding. Kleine plannen hebben er geen. */
export interface PlanOnderdeel extends SyncVelden {
  id: string;
  planId: string;
  naam: string;
  volgorde: number;
}

/** Waar een bijlage bij hoort: het plan of één taak, nooit allebei. */
export type BijlageDoel = { planId: string; taakId?: undefined } | { taakId: string; planId?: undefined };

/**
 * Voorbereiding (docs/thuisplanner-plannen-bijlagen.md): de koppeling tussen een document (besluit 17) en een plan of taak.
 * Er is nog geen upload en geen scherm; het document zelf staat hier bewust niet in, zodat er nooit een kopie ontstaat.
 */
export interface PlanKoppeling {
  id: string;
  documentId: string;
  doel: BijlageDoel;
}

// ---- F8 Vakanties (docs/thuisplanner-vakanties.md). Los van Item: een vakantie is geen afspraak, taak of boodschap. ----

export interface Vakantie extends SyncVelden {
  id: string;
  naam: string;
  /** Leeg: nog geen datum. */
  vertrek: Datum | null;
  /** Alleen met een vertrekdatum. Leeg: de vakantie telt als hoogstens 14 dagen. */
  terug: Datum | null;
  bestemming?: string;
  notities?: string;
  /**
   * P7c: vanaf wanneer de voorbereidingen zonder datum in de Agenda en op het Overzicht staan (de standaard voor deze
   * vakantie; een taak kan afwijken). Ontbreekt het veld, dan is het niet gewijzigd; een rij zonder waarde geldt als 'direct'.
   */
  takenInAgenda?: TaakMoment;
}

/**
 * P7c (docs/thuisplanner-vakantietaken-zichtbaarheid.md §3.1): de zeven keuzes. In de database als Engelse code
 * (lib/lokaal/omzetten.ts zet ze om); hier de Nederlandse naam.
 */
export type TaakMoment = 'direct' | 'maand' | 'twee-weken' | 'week' | 'dag' | 'vertrek' | 'alleen-vakantie';

/** Een extra inpaklijst bij één vakantie ("Oma", "Paard", "Kampeerspullen"); geen lid, geen account (§20). */
export interface Paklijst extends SyncVelden {
  id: string;
  vakantieId: string;
  naam: string;
}

/** Waar een pakitem hoort: een lid, Gezamenlijk (null) of een extra lijst. */
export type PakDoel = LidId | null | { lijst: string };

export interface Pakitem extends SyncVelden {
  id: string;
  vakantieId: string;
  /** Leeg (en geen lijst): Gezamenlijk. */
  lid: LidId | null;
  /** Een extra lijst (dan geen lid). */
  lijst?: string | null;
  naam: string;
  ingepakt: boolean;
  ingepaktOp?: string | null;
  ingepaktDoor?: LidId | null;
}

/** Een boodschap voor een vakantie. Afgehandeld: gekocht en daarna voor iets anders weer op de lijst gezet. */
export interface VakantieKoppeling {
  id: string;
  vakantieId: string;
  boodschapId: string;
  afgehandeld: boolean;
  versie?: number;
}
