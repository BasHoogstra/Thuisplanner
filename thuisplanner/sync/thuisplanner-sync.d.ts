// Typen voor thuisplanner-sync.js (voor de React-app; de module zelf is gewoon JavaScript).
// Rijen zijn zoals de server ze teruggeeft (alleen expliciete kolommen, alleen wat RLS toelaat).
import type { SupabaseClient } from '@supabase/supabase-js';

export declare const STATUS: {
  readonly LADEN: 'laden'; readonly VERBONDEN: 'verbonden'; readonly SYNCHRONISEREN: 'synchroniseren';
  readonly OFFLINE: 'offline'; readonly GEEN_TOEGANG: 'geen-toegang'; readonly GESTOPT: 'gestopt';
};
export type SyncStatus = (typeof STATUS)[keyof typeof STATUS];

/** Velden voor een nog niet bevestigde toevoeging (alleen in de cache van de client). */
export interface VoorlopigeVelden {
  wachtend?: boolean;
  onzeker?: boolean;
  geweigerd?: boolean;
  inhoudNietBewaard?: boolean;
}

export interface BoodschapRij extends VoorlopigeVelden {
  /** null: inhoud niet op dit toestel (P1, inhoudNietBewaard). */
  id: string; household_id?: string; name: string | null; checked_at: string | null; version: number;
  /** "Later nodig" (nog niet direct te kopen). Ontbreekt bij een server zonder deze kolom: dan nee. */
  deferred?: boolean;
  created_at?: string; updated_at?: string;
}
export interface TaakRij extends VoorlopigeVelden {
  /** title null: inhoud niet op dit toestel (P1, inhoudNietBewaard). */
  id: string; household_id?: string; title: string | null; due_date: string | null; assignee_member_id: string | null;
  done_on: string | null; done_by_member_id?: string | null; version: number; created_at?: string; updated_at?: string;
  /** De vakantie waarvoor dit een voorbereiding is (F8), of null. */
  trip_id?: string | null;
  /**
   * P7c (migratie 20261127120000): de afwijking per taak van wanneer een voorbereiding zonder datum in de Agenda staat;
   * null = volg de vakantie. Ontbreekt bij een voorlopige rij zonder dit veld.
   */
  trip_visibility?: TaakZichtbaarheid | null;
  /** Het spul waar deze taak bij hoort (Mijn spullen, migratie 29), of null. Alleen met de optie spullen. */
  possession_id?: string | null;
  /** Plannen (besluit 18), alleen met de optie plannen: het plan en onderdeel van deze taak, en "Bezig" (started_on). */
  plan_id?: string | null;
  plan_section_id?: string | null;
  started_on?: string | null;
}
/** Notities (besluit 22, migratie 20261213120000): gedeeld of privé; alleen met de optie notities. */
export interface NotitieRij {
  id: string; household_id?: string; title: string; body: string | null; visibility: 'household' | 'private';
  owner_member_id: string; version: number; created_at?: string; updated_at?: string; deleted_at?: string | null;
  wachtend?: boolean;
}
export interface NotitieRegelRij {
  id: string; note_id: string; name: string; position: number; checked_at: string | null;
  checked_by_member_id?: string | null; version: number; updated_at?: string; wachtend?: boolean;
}
export interface NotitieKoppelingRij {
  id: string; note_id: string; target: 'shopping' | 'trip' | 'plan'; trip_id: string | null; plan_id: string | null;
  version: number; wachtend?: boolean;
}
export interface NotitiePinRij { id: string; note_id: string; member_id: string; pinned: boolean; version: number }
/** Plannen (besluit 18, migratie 20261111120000): gedeeld binnen het huishouden. */
export interface PlanRij {
  id: string; household_id?: string; title: string; description: string | null; due_date: string | null;
  member_ids: string[]; closed_on: string | null; version: number; created_at?: string; updated_at?: string; wachtend?: boolean;
}
export interface PlanOnderdeelRij {
  id: string; household_id?: string; plan_id: string; name: string; position: number; version: number;
  created_at?: string; updated_at?: string; wachtend?: boolean;
}
/** Evenementen V1 (migratie 20261211120000): gedeeld binnen het huishouden. De items zijn geen taken. */
export interface EvenementRij {
  id: string; household_id?: string; name: string; occasion_date: string; description: string | null; archived_on: string | null;
  version: number; created_at?: string; updated_at?: string; wachtend?: boolean;
}
export interface EvenementLijstRij {
  id: string; household_id?: string; occasion_id: string; name: string; due_date: string | null; position: number; version: number;
  created_at?: string; updated_at?: string; wachtend?: boolean;
}
export interface EvenementItemRij {
  id: string; household_id?: string; occasion_id: string; list_id: string; name: string;
  /** Afgevinkt: het moment (de server zet het), en wie (een lid van dit huishouden). */
  done_at: string | null; done_by_member_id: string | null;
  version: number; created_at?: string; updated_at?: string; wachtend?: boolean;
}
export interface AfspraakRij extends VoorlopigeVelden {
  id: string; household_id?: string; owner_member_id?: string; visibility: 'household' | 'private';
  start_date: string | null; start_time: string | null; end_date: string | null; end_time: string | null;
  recurrence_freq?: 'daily' | 'weekly' | 'monthly' | 'yearly' | null; recurrence_until?: string | null;
  series_id?: string | null; original_date?: string | null; version: number; is_busy: boolean;
  title: string | null; location?: string | null; notes?: string | null; preparation?: string | null;
  participant_ids: string[];
}
export interface LidRij {
  id: string; household_id: string; display_name: string; kind: 'adult' | 'child'; role: string;
  status: 'active' | 'archived'; color: string | null; has_account: boolean; sort: number; created_at: string;
}
export interface Uitzondering { series_id: string; occurrence_date: string }

/** F8 Vakanties. name null: inhoud niet op dit toestel (P1, inhoudNietBewaard). */
export interface VakantieRij extends VoorlopigeVelden {
  id: string; household_id?: string; name: string | null; start_date: string | null; end_date: string | null;
  destination: string | null; notes: string | null; version: number; created_at?: string; updated_at?: string;
  /** P7c (migratie 20261127120000): de standaard voor de voorbereidingen. Ontbreekt bij een voorlopige rij zonder dit veld. */
  task_visibility?: TaakZichtbaarheid;
}
/** P7c: de zeven codes van trips.task_visibility en tasks.trip_visibility (de check in de database). */
export type TaakZichtbaarheid = 'immediately' | 'month' | 'two_weeks' | 'week' | 'day' | 'departure' | 'trip_only';
/** member_id én list_id null: Gezamenlijk; list_id: een extra lijst (§20). trip_id en name null: inhoud niet op dit toestel (P1). */
export interface PakitemRij extends VoorlopigeVelden {
  id: string; household_id?: string; trip_id: string | null; member_id: string | null; list_id?: string | null; name: string | null;
  packed_at: string | null; packed_by_member_id?: string | null; version: number; created_at?: string; updated_at?: string;
}
/** Een extra inpaklijst bij een vakantie ("Oma", "Paard"). name null: inhoud niet op dit toestel (P1). */
export interface PaklijstRij extends VoorlopigeVelden {
  id: string; household_id?: string; trip_id: string | null; name: string | null; version: number; created_at?: string; updated_at?: string;
}
/** Een boodschap voor een vakantie. settled_at: afgehandeld (gekocht en daarna voor iets anders teruggezet). */
export interface VakantieKoppelingRij {
  id: string; household_id: string; trip_id: string; shopping_item_id: string; settled_at: string | null;
  version: number; created_at: string; updated_at: string;
}
/** Mijn spullen & Documenten (migratie 29): een spul (aankoopdossier). Een persoonlijk spul van een ander komt nooit binnen. */
export interface SpulRij extends VoorlopigeVelden {
  id: string; household_id: string; name: string; category: string | null; brand: string | null; model: string | null; serial: string | null;
  purchase_date: string | null; shop: string | null; price_cents: number | null; currency: string; order_number: string | null;
  warranty_commercial_until: string | null; warranty_extra_until: string | null; warranty_extra_provider: string | null; notes: string | null;
  visibility: 'household' | 'private'; owner_member_id: string; field_status: Record<string, 'voorstel'>;
  version: number; created_at?: string; updated_at?: string; deleted_at: string | null;
}
/** Een document: één rij, één bestand op storage_path. upload_status zet alleen de server ('klaar' na bevestig-upload). */
export interface DocumentRij extends VoorlopigeVelden {
  id: string; household_id: string; title: string; kind: string; document_date: string | null; visibility: 'household' | 'private';
  owner_member_id: string; upload_status: 'wacht' | 'klaar' | 'mislukt'; storage_path?: string; mime: string; size_bytes: number;
  sha256: string | null; version: number; created_at?: string; updated_at?: string; deleted_at: string | null;
}
/** Document ↔ spul (veel-op-veel); alleen de actuele koppelingen. */
export interface DocumentKoppelingRij { id: string; household_id: string; document_id: string; possession_id: string; version: number; created_at?: string; wachtend?: boolean }
/** Wat vinkjesTerugzetten nodig heeft om vinkjes precies terug te zetten. */
export interface VinkjeTerug { id: string; version: number; packed: true; packed_at: string | null; packed_by: string | null }
/** Eén overname: de doelvakantie en het aanmaakmoment dat de database aan al haar items en nieuwe lijsten gaf. */
export interface Overname { vakantie: string; moment: string }

export interface Melding { soort: string; tekst: string; id?: string }
/** De server kent een gevraagde kolom, tabel of functie niet (een migratie ontbreekt nog): melding 'bijwerken'. */
export declare function schemaAchter(fout: { code?: string } | null | undefined): boolean;

export interface Toestand {
  status: SyncStatus;
  melding: Melding | null;
  laatstOpgehaald: string | null;
  opslagDuurzaam: boolean | null;
  bewaardOpToestel?: number;
  lid: { household_id: string; member_id: string; role: string } | null;
  leden: LidRij[];
  boodschappen: BoodschapRij[];
  taken: TaakRij[];
  afspraken: AfspraakRij[];
  uitzonderingen: Uitzondering[];
  /** Alle (niet-verwijderde) vakanties van het huishouden. */
  vakanties: VakantieRij[];
  /** Pakitems van vakanties die niet voorbij zijn, plus van geopende afgelopen vakanties (vakantieOpenen). */
  pakitems: PakitemRij[];
  /** Extra inpaklijsten van dezelfde vakanties, in de volgorde van aanmaken. */
  paklijsten: PaklijstRij[];
  /** Koppelingen vakantie–boodschap van dezelfde vakanties (ook afgehandelde). */
  vakantieKoppelingen: VakantieKoppelingRij[];
  /** Alleen met de optie spullen: spullen en documenten (niet verwijderd of nog in de prullenbak) en de koppelingen. */
  spullen: SpulRij[];
  documenten: DocumentRij[];
  documentKoppelingen: DocumentKoppelingRij[];
  /** Alleen met de optie plannen: niet verwijderde plannen en onderdelen. */
  plannen: PlanRij[];
  planOnderdelen: PlanOnderdeelRij[];
  /** Alleen met de optie evenementen: niet verwijderde evenementen, en hun niet verwijderde lijsten en items. */
  evenementen: EvenementRij[];
  evenementLijsten: EvenementLijstRij[];
  evenementItems: EvenementItemRij[];
  /** Alleen met de optie notities: ook verwijderde notities die nog terug te zetten zijn. */
  notities: NotitieRij[];
  notitieRegels: NotitieRegelRij[];
  notitieKoppelingen: NotitieKoppelingRij[];
  notitiePins: NotitiePinRij[];
}

export interface Resultaat {
  ok: boolean;
  id?: string;
  data?: unknown;
  melding?: Melding | null;
  onzeker?: boolean;
  geweigerd?: boolean;
  mogelijkDubbel?: string;
  inhoudOntbreekt?: boolean;
  vervallen?: boolean;
  /** Toevoegen met een vaste UUID: die rij bestond al en is intussen verwijderd. */
  verwijderd?: boolean;
  /** Bij regels van een notitie: welke er niet meer staan. */
  ids?: string[];
}

export interface NieuweAfspraak {
  id?: string; version?: number | null; start_date: string; start_time?: string | null; end_date?: string | null;
  end_time?: string | null; visibility?: 'household' | 'private'; title: string; location?: string | null;
  notes?: string | null; preparation?: string | null; participant_ids?: string[] | null;
  recurrence_freq?: string | null; recurrence_until?: string | null;
}

export type Inhoud =
  | { soort: 'boodschap'; naam: string }
  | { soort: 'taak'; titel: string; velden?: Record<string, unknown> }
  | { soort: 'afspraak'; afspraak: NieuweAfspraak }
  | { soort: 'vakantie'; vakantie: NieuweVakantie }
  | { soort: 'pakitem'; pakitem: { trip_id: string; member_id: string | null; list_id?: string | null; name: string } }
  | { soort: 'paklijst'; paklijst: { trip_id: string; name: string } };

export interface NieuweVakantie { name: string; start_date?: string | null; end_date?: string | null; destination?: string | null; notes?: string | null; task_visibility?: TaakZichtbaarheid }

export interface Openstaand { soort: string; id: string; staat: string; bewaard: boolean; zonderInhoud: boolean }

export interface Acties {
  /** opties.vakantie: de boodschap is (ook) voor deze vakantie. */
  boodschapToevoegen(naam: string, opties?: { bewustNieuw?: boolean; vakantie?: string; later?: boolean }): Promise<Resultaat>;
  boodschapLater(item: BoodschapRij, later: boolean, versie?: number): Promise<Resultaat>;
  boodschapAfvinken(item: BoodschapRij): Promise<Resultaat>;
  boodschapHernoemen(item: BoodschapRij, naam: string, versie?: number): Promise<Resultaat>;
  boodschapVerwijderen(item: BoodschapRij): Promise<Resultaat>;
  taakToevoegen(titel: string, velden?: Record<string, unknown>, opties?: { bewustNieuw?: boolean }): Promise<Resultaat>;
  taakBijwerken(taak: TaakRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  /** vandaag: de dag die de app als "vandaag" toont (jjjj-mm-dd); zonder: de lokale datum van dit toestel. */
  taakAfvinken(taak: TaakRij, vandaag?: string): Promise<Resultaat>;
  taakVerwijderen(taak: TaakRij): Promise<Resultaat>;
  afspraakBewaren(a: NieuweAfspraak, opties?: { bewustNieuw?: boolean }): Promise<Resultaat>;
  afspraakVerwijderen(a: { id: string; version: number }): Promise<Resultaat>;
  afspraakVoorkomenWijzigen(reeksId: string, datum: string, a: NieuweAfspraak): Promise<Resultaat>;
  afspraakVoorkomenVerwijderen(reeksId: string, datum: string): Promise<Resultaat>;
  /** Een opdracht zonder inhoud op dit toestel (P1) opnieuw invoeren, onder dezelfde UUID. */
  /** Bij een boodschap kan de vakantie mee: { soort: 'boodschap', naam, vakantie }. */
  opnieuwInvoeren(id: string, inhoud: Inhoud | { soort: 'boodschap'; naam: string; vakantie?: string }): Promise<Resultaat>;
  // ---- Vakanties (F8) ----
  vakantieToevoegen(v: NieuweVakantie, opties?: { bewustNieuw?: boolean }): Promise<Resultaat>;
  vakantieBijwerken(v: VakantieRij, velden: Partial<NieuweVakantie>, versie?: number): Promise<Resultaat>;
  /** data[0].version: nodig voor vakantieHerstellen. */
  vakantieVerwijderen(v: VakantieRij): Promise<Resultaat>;
  vakantieHerstellen(v: VakantieRij, versie: number): Promise<Resultaat>;
  /** Een afgelopen vakantie tonen: haar paklijst gaat mee in elke ophaalronde tot vakantieSluiten. */
  vakantieOpenen(id: string): Promise<void>;
  vakantieSluiten(id: string): void;
  /** lidId null: Gezamenlijk; opties.lijst: in een extra lijst. Dezelfde tekst in die lijst: melding "dubbel". */
  pakitemToevoegen(vakantieId: string, lidId: string | null, naam: string, opties?: { bewustNieuw?: boolean; lijst?: string }): Promise<Resultaat>;
  pakitemAfvinken(item: PakitemRij): Promise<Resultaat>;
  /** Verplaatsen naar een lid, Gezamenlijk of een extra lijst (nooit lid én lijst). */
  pakitemBijwerken(item: PakitemRij, velden: { name?: string; member_id?: string | null; list_id?: string | null }, versie?: number): Promise<Resultaat>;
  /** data[0].version: nodig voor pakitemHerstellen. */
  pakitemVerwijderen(item: PakitemRij): Promise<Resultaat>;
  pakitemHerstellen(item: PakitemRij, versie: number): Promise<Resultaat>;
  /** Onzeker? Dezelfde opdracht opnieuw meegeven: dezelfde items, niets dubbel. */
  /** lijsten: extra lijsten van de bron die mee moeten (alleen bij iedereen). nieuweLijsten: door deze overname gemaakt. */
  paklijstOvernemen(o: { van: string; naar: string; lid?: string | null; gezamenlijk?: boolean; lijsten?: string[] | null; opdracht?: string | null }):
    Promise<Resultaat & { opdracht: string; items?: { id: string; member_id: string | null; list_id: string | null; name: string }[];
      /** Het werkelijke aantal overgenomen items (items bevat er via de API hoogstens 1000). */
      aantal?: number;
      /** Wat ongedaan maken nodig heeft: de vakantie en het aanmaakmoment van deze overname (leeg als dat niet op te vragen was). */
      overname?: Overname; nieuweLijsten?: string[] }>;
  /** Alleen items van die overname die niemand aanpaste, in één opdracht (alles of niets); de rest blijft staan (gebleven). Nieuwe lijsten die daarna leeg zijn, verdwijnen. */
  overnemenOngedaanMaken(overname: Overname, nieuweLijsten?: string[]): Promise<Resultaat & { verwijderd?: number; gebleven?: number }>;
  /** groep: een lid, null (Gezamenlijk: geen lid én geen lijst), 'iedereen' of een extra lijst ({ lijst }). */
  vinkjesOpnieuw(vakantieId: string, groep: string | null | 'iedereen' | { lijst: string }): Promise<Resultaat & { terug?: VinkjeTerug[]; overgeslagen?: number }>;
  // ---- Extra inpaklijsten (§20) ----
  /** Dezelfde naam bij die vakantie: melding "dubbel"; de naam van een lid of "Gezamenlijk": melding "ongeldig". */
  paklijstToevoegen(vakantieId: string, naam: string, opties?: { bewustNieuw?: boolean }): Promise<Resultaat>;
  paklijstHernoemen(lijst: PaklijstRij, naam: string, versie?: number): Promise<Resultaat>;
  /** Lijst en items samen. data[0] = { version, items, outcome }; met die versie maakt paklijstHerstellen het ongedaan. */
  paklijstVerwijderen(lijst: PaklijstRij): Promise<Resultaat>;
  paklijstHerstellen(lijst: PaklijstRij, versie: number): Promise<Resultaat>;
  vinkjesTerugzetten(vakantieId: string, terug: VinkjeTerug[]): Promise<Resultaat & { overgeslagen?: number }>;
  boodschapOntkoppelen(k: VakantieKoppelingRij): Promise<Resultaat>;
  boodschapKoppelingHerstellen(k: VakantieKoppelingRij, versie: number): Promise<Resultaat>;
  // Mijn spullen & Documenten (alleen met de optie spullen). Toevoegen met een vaste UUID van de app.
  spulToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  spulBijwerken(s: SpulRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  spulVerwijderen(s: SpulRij): Promise<Resultaat>;
  spulTerugzetten(s: SpulRij, versie?: number): Promise<Resultaat>;
  documentBegin(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  documentBijwerken(d: DocumentRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  documentVerwijderen(d: DocumentRij): Promise<Resultaat>;
  documentTerugzetten(d: DocumentRij, versie?: number): Promise<Resultaat>;
  documentKoppelen(documentId: string, spulId: string, id: string): Promise<Resultaat>;
  documentOntkoppelen(k: DocumentKoppelingRij): Promise<Resultaat>;
  // Notities (alleen met de optie notities). Toevoegen met een vaste UUID van de app.
  notitieToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  notitieBijwerken(n: NotitieRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  regelsToevoegen(notitieId: string, regels: { id: string; name: string; position: number }[]): Promise<Resultaat>;
  regelAfvinken(regel: NotitieRegelRij): Promise<Resultaat>;
  regelHernoemen(regel: NotitieRegelRij, name: string, versie?: number): Promise<Resultaat>;
  regelVerwijderen(regel: NotitieRegelRij): Promise<Resultaat>;
  regelHerstellen(regel: NotitieRegelRij): Promise<Resultaat>;
  notitieKoppelen(notitieId: string, doel: { target: 'shopping' | 'trip' | 'plan'; trip_id?: string; plan_id?: string }, id: string): Promise<Resultaat>;
  notitieOntkoppelen(k: NotitieKoppelingRij): Promise<Resultaat>;
  notitiePinnen(notitieId: string, memberId: string, pinned: boolean, id: string): Promise<Resultaat>;
  // Plannen (alleen met de optie plannen). Toevoegen met een vaste UUID van de app.
  planToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  planBijwerken(p: PlanRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  /** data[0] = { version, tasks, outcome }; met die versie zet planHerstellen het terug. */
  planVerwijderen(p: PlanRij, metTaken?: boolean): Promise<Resultaat>;
  planHerstellen(p: PlanRij, versie: number): Promise<Resultaat>;
  onderdeelToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  onderdeelBijwerken(o: PlanOnderdeelRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  onderdeelVerwijderen(o: PlanOnderdeelRij): Promise<Resultaat>;
  // Evenementen (alleen met de optie evenementen). Toevoegen met een vaste UUID van de app; wijzigen met versiecontrole.
  evenementToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  /** Ook archiveren ({ archived_on }), verwijderen ({ deleted_at }) en terugzetten ({ deleted_at: null }). */
  evenementBijwerken(e: EvenementRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  evenementLijstToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  evenementLijstBijwerken(l: EvenementLijstRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  evenementItemToevoegen(id: string, velden: Record<string, unknown>): Promise<Resultaat>;
  evenementItemBijwerken(i: EvenementItemRij, velden: Record<string, unknown>, versie?: number): Promise<Resultaat>;
  /** Afvinken (true) of heropenen (false): een gewenste stand; stond het er al zo, dan is dat ook gelukt. */
  evenementItemAfvinken(i: EvenementItemRij, klaar: boolean): Promise<Resultaat>;
  opnieuwProberen(id: string): Promise<Resultaat>;
  vergeten(id: string): boolean;
  meldingWeg(): void;
}

export interface Sync {
  start(): Promise<void>;
  stop(): Promise<void>;
  vernieuw(): Promise<void>;
  acties: Acties;
  verwerkSeintje(bericht: unknown): void;
  readonly toestand: Toestand;
  readonly statistiek: { seintjes: number; genegeerd: number; rondes: number };
  readonly openstaand: Openstaand[];
  readonly kanaalNaam: string | null;
  vergeten(id: string): boolean;
}

export declare function maakSync(o: {
  supabase: SupabaseClient;
  huishoudenId: string;
  opWijziging?: (t: Toestand) => void;
  vangnetMs?: number;
  debounceMs?: number;
  paginaGrootte?: number;
  opslag?: Storage | null;
  /** Ook de inhoud duurzaam bewaren: alleen de ontwikkelmodus met fictieve gegevens (P3). Standaard niet (P1). */
  bewaarInhoud?: boolean;
  geheugen?: Map<string, unknown>;
  spoor?: (soort: string, status: string) => void;
  /** De dag die de app als "vandaag" toont (jjjj-mm-dd); bepaalt welke vakanties voorbij zijn. Standaard lokaleDatum(). */
  vandaag?: () => string;
  /** Ook Mijn spullen & Documenten (migratie 29). Standaard uit: dan precies de zoekopdrachten van daarvoor. */
  spullen?: boolean;
  /** Ook Plannen (migratie 20261111120000). Standaard uit: dan precies de zoekopdrachten van daarvoor. */
  plannen?: boolean;
  /** Ook Evenementen (migratie 20261211120000). Standaard uit: dan precies de zoekopdrachten van daarvoor. */
  evenementen?: boolean;
  /** Ook Notities (migratie 20261213120000). Standaard uit. */
  notities?: boolean;
}): Sync;

/** De laatste dag van een vakantie: einddatum, of vertrek + 13 dagen; zonder datum null. */
export declare function laatsteDag(v: { start_date: string | null; end_date: string | null }): string | null;
/** Voorbij op deze dag? Een vakantie zonder datum is nooit voorbij. */
export declare function vakantieVoorbij(v: { start_date: string | null; end_date: string | null }, vandaag: string): boolean;

/** UUID v4 met crypto.randomUUID of, zonder secure context, crypto.getRandomValues (nooit Math.random). */
/** De kalenderdag op dit toestel (jjjj-mm-dd), niet in UTC. */
export declare function lokaleDatum(d?: Date): string;
export declare function uuidV4(c?: Pick<Crypto, 'getRandomValues'> & { randomUUID?: () => string }): string;

export declare function meldingVoor(fout: unknown): Melding | null;

/** Onbevestigde opdrachten van dit account op dit toestel (alle huishoudens; P2). */
export declare function onbevestigdOpToestel(o: { opslag?: Storage | null; geheugen?: Map<string, unknown>; gebruiker: string | null }): number;
/** Ze allemaal van dit toestel wissen, alleen na een keuze van de gebruiker bij uitloggen (P2). Geeft het aantal. */
export declare function wisOnbevestigdOpToestel(o: { opslag?: Storage | null; geheugen?: Map<string, unknown>; gebruiker: string | null }): number;
