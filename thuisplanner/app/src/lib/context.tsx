import { createContext, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LidRij, Melding as SyncMelding, SyncStatus } from '../../../sync/thuisplanner-sync.js';
import type { Lidmaatschap, UitnodigingVoorMij, Uitkomst } from './lokaal/sessie';
import type { Acties, DemoExtra, Staat } from './acties';
import type { GezinsFilter } from './filter';
import type { OnlineOmgeving } from './omgeving';
import type { NotitieGeheugen } from './notitie';
import type { Datum, Huishouden, Item, Lid, LidId, Tijd } from './types';
import type { AgendaStijl } from './voorkeuren';
import type { VoorkeurenToegang } from './voorkeuren-opslag';
import type { MeldingenToegang } from './meldingen/opslag';
import type { UiterlijkToegang } from './uiterlijk';
import type { InstellingenPad } from '../screens/Instellingen';
import type { MislukteInvoer } from './mislukte-invoer';

/** taken: de takenweergave binnen de Agenda (besluit Bas, 10 november 2026), geen eigen hoofdknop. */
export type AgendaWeergave = 'dag' | 'week' | 'maand' | 'taken';

/** Wat de Agenda toont. Meerdaags en Lijst horen alleen bij variant A (Agenda 2.0) en zijn geen standaardweergave. */
export type AgendaBeeld = AgendaWeergave | 'meerdaags' | 'lijst';

/** Variant A: hoeveel de maand toont. compact: een stip, gestapeld: balkjes, details: titels, dag: de gekozen dag eronder. */
export type MaandModus = 'compact' | 'gestapeld' | 'details' | 'dag';

/** Waar je in de agenda bent; blijft staan als je even naar een ander scherm gaat. */
export interface AgendaStand {
  weergave: AgendaBeeld;
  datum: Datum;
  filter: GezinsFilter;
  /** Alleen variant A; leeg is de standaard (compact, op de laptop details). */
  maandModus?: MaandModus;
  /** Taken zonder datum uitgeklapt (A8); leeg of false is dicht. Blijft staan tijdens het navigeren, niet na herladen. */
  zonderDatumOpen?: boolean;
  /** De groep "Taken uit plannen" binnen Zonder datum uitgeklapt (besluit 18); dezelfde regels als hierboven. */
  planTakenOpen?: boolean;
}

export type Soort = 'afspraak' | 'taak' | 'boodschap';

/** De schermen: één staat en één set handelingen, in de demo en online gelijk (acties.ts, KG-5E licht). */
export interface AppContext extends Acties {
  /** Mislukte invoer van invoerregels, buiten de schermen (components/NietOpgeslagen.tsx). Per lid; in tests soms leeg. */
  mislukteInvoer?: MislukteInvoer;
  staat: Staat;
  /** Alleen in de demo: een andere voorbeelddag kiezen (Meer). Online undefined. */
  demo?: Pick<DemoExtra, 'scenario' | 'kiesScenario'>;
  huishouden: Huishouden;
  vandaag: Datum;
  nu: Tijd;
  uur: number;
  lid: (id: LidId) => Lid | undefined;
  /** Opent het centrale venster voor iets nieuws, eventueel al op een bepaalde dag. */
  openToevoegen: (soort?: Soort, datum?: Datum) => void;
  /** Opent een bestaand item om te bekijken, bewerken of verwijderen. */
  openItem: (id: string) => void;
  gaNaar: (scherm: Scherm) => void;
  /** F8: de geopende vakantie op het scherm Vakanties (null: het overzicht). */
  vakantie: string | null;
  /** Opent een vakantie (of het overzicht met null) op het scherm Vakanties. */
  openVakantie: (id: string | null) => void;
  /** Spullen & documenten: waar je bent ("", "documenten", "spul/<id>" of "document/<id>"). */
  spullenPad: string;
  openSpullen: (pad?: string) => void;
  /** Besluit 18: het geopende plan op het scherm Plannen (null: het overzicht). Alleen in de demo. */
  plan: string | null;
  openPlan: (id: string | null) => void;
  /** Evenementen V1: het geopende evenement (of null = het overzicht). */
  evenement: string | null;
  openEvenement: (id: string | null) => void;
  /** Besluit 22: de geopende notitie op het scherm Notities (null: het overzicht). */
  notitie: string | null;
  /** Besluit 22: nog niet opgeslagen invoer van Notities (werkgeheugen van de sessie, zie lib/notitie.ts). */
  notitieGeheugen: NotitieGeheugen;
  openNotitie: (id: string | null) => void;
  agenda: AgendaStand;
  zetAgenda: (stand: Partial<AgendaStand>) => void;
  /** Agenda 2.0: de gekozen indeling (voorkeur per account). undefined: er is geen keuze, dan geldt B. */
  agendaStijl?: AgendaStijl;
  /** Besluit 20: de persoonlijke voorkeuren van dit account. null: online zonder de migratie (VITE_VOORKEUREN uit). */
  voorkeuren: VoorkeurenToegang | null;
  /** Uiterlijk: licht of donker en het palet, op dit toestel. null of leeg: er is geen keuze (VITE_UITERLIJK uit). */
  uiterlijk?: UiterlijkToegang | null;
  /** Waar je bent in Persoonlijke instellingen ("" is het overzicht). */
  instellingenPad: InstellingenPad;
  openInstellingen: (pad: InstellingenPad) => void;
  /** Pushmeldingen (fase 1): null zonder VITE_MELDINGEN=aan of zonder voorkeuren; dan nergens iets over meldingen. */
  meldingen?: MeldingenToegang | null;
  lokaal?: LokaalContext;
}

/**
 * Alleen in de lokale Supabase-modus (zie lib/lokaal). In de demo-modus is dit undefined en tonen de
 * schermen niets van accounts of synchronisatie.
 */
export interface LokaalContext {
  /** lokaal (fictief, eigen netwerk), staging (de testomgeving online), beta (de besloten bèta) of productie. */
  omgeving: 'lokaal' | OnlineOmgeving;
  /** Plannen aan (VITE_PLANNEN=aan, met migratie 20261111120000). Anders is Plannen online niet zichtbaar. */
  plannen?: boolean;
  /** Evenementen aan (VITE_EVENEMENTEN=aan, met migratie 20261211120000). Anders is Evenementen online niet zichtbaar. */
  evenementen?: boolean;
  /** Notities aan (VITE_NOTITIES=aan, met migratie 20261213120000). */
  notities?: boolean;
  /** Sessiediagnose (VITE_SESSIEDIAGNOSE=aan; P1): Meer → Over deze app → Diagnose. */
  sessiediagnose?: boolean;
  /** Huishoudbeheer (KG-5H): het huidige huishouden met je rol, je andere huishoudens en de leden. */
  beheer: {
    client: SupabaseClient;
    huishouden: Lidmaatschap;
    huishoudens: Lidmaatschap[];
    leden: LidRij[];
    kies: (id: string) => void;
  };
  /** Uitnodigingen voor het bevestigde e-mailadres van dit account (KG-5H deel 1b). */
  uitnodigingen: {
    lijst: UitnodigingVoorMij[];
    /** Voor de melding op Vandaag: zonder wat je met "Later" hebt weggezet (tot de app opnieuw opent). */
    melding: UitnodigingVoorMij[];
    bekijk: (u: UitnodigingVoorMij) => void;
    later: () => void;
  };
  account: string;
  /** Account in Meer (KG-5H deel 2): overal uitloggen en het adres wijzigen. */
  accountBeheer: {
    /** wissen: na de waarschuwing gekozen om onbevestigde opdrachten van dit toestel te wissen (P2). */
    uitloggenOveral: (opties?: { wissen?: boolean }) => Promise<void>;
    wijzigAdres: (nieuw: string) => Promise<Uitkomst>;
    /** captchaToken: een vers Turnstile-token, na TPK06 (eerst een captcha). */
    bevestigAdres: (email: string, code: string, captchaToken?: string | null) => Promise<Uitkomst<'gewijzigd' | 'nog-een'>>;
    wijziging: { nieuw: string } | null;
    /** De Turnstile-sitekey van deze omgeving (null: geen captcha, bijvoorbeeld lokaal). */
    captchaSitekey: string | null;
  };
  status: SyncStatus;
  /** true zodra de eerste ophaalronde van de server is gelukt (ook als het later offline gaat). */
  opgehaald: boolean;
  /** false: deze browser bewaart niets; onbevestigde opdrachten gaan verloren bij sluiten. */
  opslagDuurzaam: boolean | null;
  /** Melding van de sync-module (conflict, geen verbinding, niet bevestigd, ...). */
  syncMelding: SyncMelding | null;
  syncMeldingWeg: () => void;
  /** Opdrachten die nog niet door de server zijn bevestigd (op dit toestel). */
  openstaand: { soort: string; id: string; staat: string; bewaard: boolean; zonderInhoud: boolean }[];
  opnieuwProberen: (id: string) => void;
  vergeten: (id: string) => void;
  /** Een opdracht zonder bewaarde inhoud (P1) opnieuw invoeren, met dezelfde opdracht-ID. */
  herinvoeren: (id: string, item: Item, melding?: string) => Promise<boolean>;
  /** Onbevestigde opdrachten van dit account op dit toestel (alle huishoudens), voor de waarschuwing bij uitloggen (P2). */
  onbevestigdOpToestel: () => number;
  /** Eerst laten nakijken: opnieuw ophalen, zodat wat de server al heeft, bevestigd wordt. */
  nakijken: () => void | Promise<void>;
  uitloggen: (opties?: { wissen?: boolean }) => void;
}

export type Scherm = 'vandaag' | 'agenda' | 'boodschappen' | 'meer' | 'vakanties' | 'spullen' | 'plannen' | 'evenementen' | 'notities' | 'instellingen';

export const Ctx = createContext<AppContext | null>(null);

export function useApp(): AppContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp buiten <App>');
  return c;
}
