// Besluit 20: persoonlijke instellingen (docs/thuisplanner-besluit20-bouwvoorstel.md §2 en §5.1). Pure regels, los getest
// (tests/voorkeuren.test.ts). Een voorkeur verandert alleen de eigen weergave: nooit gedeelde gegevens, privacy of wat een
// ander ziet. Per account, nooit per huishouden of lid.
//
// Opslag: platte sleutels met een vaste set waarden, dezelfde lijst als de controle in de database
// (migratie 20261124120000_account_preferences.sql). Een ontbrekende of onbekende sleutel is de standaard.
import type { AgendaWeergave } from './context';

/** Waar de app opent zonder eigen adres. "taken" is de takenweergave van de Agenda. */
export type Startscherm = 'vandaag' | 'agenda' | 'taken' | 'boodschappen';
/** Wiens agenda bij openen: als woord, niet als lid-id, zodat het in elk huishouden van het account werkt. */
export type AgendaWie = 'iedereen' | 'ik';
/** Agenda 2.0: de indeling van de Agenda. b (standaard): weeklijst; a: doorlopende maand en een dag met uren. */
export type AgendaStijl = 'a' | 'b';
/** De vier onderdelen van het Overzicht (besluit 19). "verder": de vakantie en de suggestie. */
export type OverzichtDeel = 'afspraken' | 'taken' | 'boodschappen' | 'verder';

export interface Voorkeuren {
  startscherm: Startscherm;
  overzicht: Record<OverzichtDeel, boolean>;
  agendaWeergave: AgendaWeergave;
  agendaWie: AgendaWie;
  agendaStijl: AgendaStijl;
  /** Pushmeldingen (ontwerp pushmeldingen §3.3): de platte sleutels `meldingen.*`, elk met zijn standaard. */
  meldingen: Meldingvoorkeuren;
}

export const OVERZICHT_DELEN: OverzichtDeel[] = ['afspraken', 'taken', 'boodschappen', 'verder'];

/** Alle tijden per kwartier van `van` tot en met `tot` ("HH:MM"), voor de meldingentijden (contract pushmeldingen §2). */
export function kwartieren(van: string, tot: string): string[] {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const uit: string[] = [];
  for (let m = min(van); m <= min(tot); m += 15) uit.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return uit;
}

/** Hele-dagafspraken: "op de dag" 06:00–11:00, "de avond ervoor" 18:00–22:00 (ontwerp §3.3). */
export const HELEDAG_TIJDEN = { dag: kwartieren('06:00', '11:00'), avond: kwartieren('18:00', '22:00') } as const;
const DAGTIJDEN = kwartieren('06:00', '21:00');
const HELE_DAG_RONDOM = kwartieren('00:00', '23:45');

/**
 * Elke sleutel met zijn toegestane waarden. Dezelfde lijst staat in de database (private.voorkeur_geldig); een
 * contracttest (supabase/tests, spoor 1a) vergelijkt die twee. De `meldingen.*`-sleutels volgen het contract van de
 * pushmeldingen (docs/thuisplanner-pushmeldingen-contract.md §2).
 */
export const SLEUTELS = {
  startscherm: ['vandaag', 'agenda', 'taken', 'boodschappen'],
  'overzicht.afspraken': [true, false],
  'overzicht.taken': [true, false],
  'overzicht.boodschappen': [true, false],
  'overzicht.verder': [true, false],
  'agenda.weergave': ['dag', 'week', 'maand', 'taken'],
  'agenda.wie': ['iedereen', 'ik'],
  'agenda.stijl': ['b', 'a'],   // migratie 20261219120000_agenda_stijl.sql
  'meldingen.aan': [true, false],
  'meldingen.kanaal.agenda': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.taken': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.boodschappen': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.verjaardagen': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.vakanties': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.spullen': ['push', 'app', 'overzicht', 'uit'],
  'meldingen.kanaal.gezin': ['push', 'app', 'overzicht', 'uit'],
  // De afwijking per gebeurtenis; 'volg' = het kanaal van het onderdeel.
  'meldingen.gebeurtenis.agenda.herinnering': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.agenda.nieuw': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.agenda.gewijzigd': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.agenda.geannuleerd': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.taken.toegewezen': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.taken.deadline': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.taken.verlopen': ['volg', 'push', 'app', 'overzicht', 'uit'],
  'meldingen.gebeurtenis.taken.afgerond': ['volg', 'push', 'app', 'overzicht', 'uit'],
  // Momenten: van de sleutels op .vooraf is de waarde een lijst van 1 tot en met 5 van deze keuzes (LIJST_MAX).
  'meldingen.agenda.vooraf': [0, 5, 10, 15, 30, 60, 120, 1440],
  'meldingen.agenda.heledag': ['uit', 'dag', 'avond'],
  'meldingen.agenda.heledag.tijd': [...HELEDAG_TIJDEN.dag, ...HELEDAG_TIJDEN.avond],
  'meldingen.taken.tijd': DAGTIJDEN,
  'meldingen.verjaardagen.vooraf': [0, 1, 7],
  'meldingen.verjaardagen.tijd': DAGTIJDEN,
  'meldingen.vakanties.vooraf': [1, 3, 7],
  'meldingen.vakanties.tijd': DAGTIJDEN,
  'meldingen.stil': [true, false],
  'meldingen.stil.van': HELE_DAG_RONDOM,
  'meldingen.stil.tot': HELE_DAG_RONDOM,
  // De pauze [van, tot) in hele seconden sinds 1970 (0 = geen); alleen set_meldingen_pauze schrijft ze.
  'meldingen.pauze.van': [],
  'meldingen.pauze.tot': [],
  'meldingen.inhoud': ['kort', 'details'],
} as const satisfies Record<string, readonly (string | boolean | number)[]>;

export type Sleutel = keyof typeof SLEUTELS;
/** De sleutels met een lijst als waarde (momenten vooraf) en die met een moment in seconden (de pauze). */
export type LijstSleutel = Extract<Sleutel, `meldingen.${string}.vooraf`>;
type PauzeSleutel = Extract<Sleutel, `meldingen.pauze.${string}`>;
export type Waarde<S extends Sleutel> = S extends LijstSleutel ? readonly number[] : S extends PauzeSleutel ? number : (typeof SLEUTELS)[S][number];
export type WaardeVan = string | boolean | number | readonly number[];
/** Hoeveel momenten iemand hoogstens kiest. */
export const LIJST_MAX = 5;
const isLijst = (s: string): boolean => s.startsWith('meldingen.') && s.endsWith('.vooraf');
const isPauze = (s: string): boolean => s.startsWith('meldingen.pauze.');

/** De sleutels van de pushmeldingen; `reset_preferences('meldingen')` haalt precies deze weg. */
export type MeldingSleutel = Extract<Sleutel, `meldingen.${string}`>;
export type Meldingvoorkeuren = { [S in MeldingSleutel]: Waarde<S> };

/** De standaarden (private.meldingen_standaard): het profiel Gebalanceerd. Ontbreekt een sleutel, dan geldt deze (geen backfill nodig). */
export const MELDINGEN_STANDAARD: Meldingvoorkeuren = Object.freeze({
  'meldingen.aan': true,
  'meldingen.kanaal.agenda': 'push',
  'meldingen.kanaal.taken': 'push',
  'meldingen.kanaal.boodschappen': 'app',
  'meldingen.kanaal.verjaardagen': 'push',
  'meldingen.kanaal.vakanties': 'app',
  'meldingen.kanaal.spullen': 'app',
  'meldingen.kanaal.gezin': 'push',
  'meldingen.gebeurtenis.agenda.herinnering': 'volg',
  'meldingen.gebeurtenis.agenda.nieuw': 'volg',
  'meldingen.gebeurtenis.agenda.gewijzigd': 'app',
  'meldingen.gebeurtenis.agenda.geannuleerd': 'volg',
  'meldingen.gebeurtenis.taken.toegewezen': 'volg',
  'meldingen.gebeurtenis.taken.deadline': 'volg',
  'meldingen.gebeurtenis.taken.verlopen': 'volg',
  'meldingen.gebeurtenis.taken.afgerond': 'app',
  'meldingen.agenda.vooraf': [30],
  'meldingen.agenda.heledag': 'dag',
  'meldingen.agenda.heledag.tijd': '08:00',
  'meldingen.taken.tijd': '08:00',
  'meldingen.verjaardagen.vooraf': [0],
  'meldingen.verjaardagen.tijd': '08:00',
  'meldingen.vakanties.vooraf': [1],
  'meldingen.vakanties.tijd': '19:00',
  'meldingen.stil': true,
  'meldingen.stil.van': '21:30',
  'meldingen.stil.tot': '07:00',
  'meldingen.pauze.van': 0,
  'meldingen.pauze.tot': 0,
  'meldingen.inhoud': 'kort',
}) as Meldingvoorkeuren;

export const MELDING_SLEUTELS = Object.keys(MELDINGEN_STANDAARD) as MeldingSleutel[];

export const STANDAARD: Voorkeuren = Object.freeze({
  startscherm: 'vandaag',
  overzicht: Object.freeze({ afspraken: true, taken: true, boodschappen: true, verder: true }),
  // Besluit Bas (28 december 2026): de maand is het uitgangspunt. Wie zelf een weergave koos, houdt die.
  agendaWeergave: 'maand',
  agendaWie: 'iedereen',
  agendaStijl: 'b',
  meldingen: MELDINGEN_STANDAARD,
}) as Voorkeuren;

/**
 * De tijd voor hele-dagafspraken zoals die geldt: past de bewaarde tijd niet bij "op de dag" of "de avond ervoor" (na
 * een wissel op een ander toestel), dan de standaard van die keuze.
 */
export function heledagTijd(m: Meldingvoorkeuren): string {
  const keuze = m['meldingen.agenda.heledag'];
  if (keuze === 'uit') return m['meldingen.agenda.heledag.tijd'];
  const lijst: readonly string[] = HELEDAG_TIJDEN[keuze];
  const t = m['meldingen.agenda.heledag.tijd'];
  return lijst.includes(t) ? t : keuze === 'dag' ? '08:00' : '19:00';
}

export function isGeldig(sleutel: string, waarde: unknown): sleutel is Sleutel {
  const lijst = Object.hasOwn(SLEUTELS, sleutel) ? (SLEUTELS as Record<string, readonly unknown[]>)[sleutel] : undefined;
  if (!lijst) return false;
  if (isPauze(sleutel)) return Number.isInteger(waarde) && (waarde as number) >= 0 && (waarde as number) <= 4_102_444_800;
  if (isLijst(sleutel)) {
    return Array.isArray(waarde) && waarde.length >= 1 && waarde.length <= LIJST_MAX && new Set(waarde).size === waarde.length
      && waarde.every(w => lijst.includes(w));
  }
  return lijst.includes(waarde);
}

/** Wat de server of de cache bewaart (platte sleutels) → voorkeuren. Onbekend of ongeldig = de standaard. */
export function uitOpslag(ruw: unknown): Voorkeuren {
  const o = ruw && typeof ruw === 'object' && !Array.isArray(ruw) ? (ruw as Record<string, unknown>) : {};
  const lees = <S extends Sleutel>(s: S, standaard: Waarde<S>): Waarde<S> => (isGeldig(s, o[s]) ? (o[s] as Waarde<S>) : standaard);
  const v: Voorkeuren = {
    startscherm: lees('startscherm', STANDAARD.startscherm),
    overzicht: {
      afspraken: lees('overzicht.afspraken', true),
      taken: lees('overzicht.taken', true),
      boodschappen: lees('overzicht.boodschappen', true),
      verder: lees('overzicht.verder', true),
    },
    agendaWeergave: lees('agenda.weergave', STANDAARD.agendaWeergave),
    agendaWie: lees('agenda.wie', STANDAARD.agendaWie),
    agendaStijl: lees('agenda.stijl', STANDAARD.agendaStijl),
    meldingen: Object.fromEntries(MELDING_SLEUTELS.map(k => [k, lees(k, MELDINGEN_STANDAARD[k])])) as Meldingvoorkeuren,
  };
  // Vangnet: het Overzicht is nooit leeg (ook niet als twee toestellen tegelijk het laatste onderdeel uitzetten).
  if (!OVERZICHT_DELEN.some(d => v.overzicht[d])) v.overzicht = { ...STANDAARD.overzicht };
  return v;
}

/** Voorkeuren → platte sleutels (voor de cache en de demo). */
export function naarOpslag(v: Voorkeuren): Record<Sleutel, WaardeVan> {
  return {
    ...weergaveNaarOpslag(v),
    ...v.meldingen,
  };
}

/** Alleen de weergave (startscherm, Overzicht en Agenda): wat `reset_preferences('weergave')` terugzet. */
function weergaveNaarOpslag(v: Voorkeuren) {
  return {
    startscherm: v.startscherm,
    'overzicht.afspraken': v.overzicht.afspraken,
    'overzicht.taken': v.overzicht.taken,
    'overzicht.boodschappen': v.overzicht.boodschappen,
    'overzicht.verder': v.overzicht.verder,
    'agenda.weergave': v.agendaWeergave,
    'agenda.wie': v.agendaWie,
    'agenda.stijl': v.agendaStijl,
  };
}

/** Meer meldingensleutels tegelijk (een profiel): alles of niets, zoals set_preferences op de server. */
export function metMeldingen(v: Voorkeuren, waarden: Partial<Meldingvoorkeuren>): Voorkeuren {
  if (!Object.entries(waarden).every(([k, w]) => isGeldig(k, w))) return v;
  return uitOpslag({ ...naarOpslag(v), ...waarden });
}

/** De pauze zoals set_meldingen_pauze haar zet: vanaf nu, of bij 0 uur gestopt. */
export const PAUZE_UREN = [1, 4, 8, 24] as const;
export type PauzeUren = 0 | typeof PAUZE_UREN[number];
export function metPauze(v: Voorkeuren, uren: PauzeUren, nuMs: number): Voorkeuren {
  const nu = Math.floor(nuMs / 1000);
  const loopt = pauzeTot(v.meldingen, nuMs) !== null;
  const { 'meldingen.pauze.van': van, 'meldingen.pauze.tot': tot } = v.meldingen;
  return metMeldingen(v, { 'meldingen.pauze.van': loopt || uren === 0 ? van : nu, 'meldingen.pauze.tot': uren === 0 ? Math.min(nu, tot) : nu + uren * 3600 });
}
/** Tot wanneer (ms) de meldingen nu gepauzeerd zijn, of null. */
export function pauzeTot(m: Meldingvoorkeuren, nuMs: number): number | null {
  return m['meldingen.pauze.van'] * 1000 <= nuMs && nuMs < m['meldingen.pauze.tot'] * 1000 ? m['meldingen.pauze.tot'] * 1000 : null;
}

/** Eén sleutel wijzigen; de uitkomst gaat door dezelfde controle als het lezen. */
export function metWaarde(v: Voorkeuren, sleutel: Sleutel, waarde: WaardeVan): Voorkeuren {
  if (!isGeldig(sleutel, waarde)) return v;
  return uitOpslag({ ...naarOpslag(v), [sleutel]: waarde });
}

/** Wat de herstelknop van een deel terugzet: de weergave laat de meldingen staan, en andersom (ontwerp §3.3). */
export type HerstelDeel = 'weergave' | 'meldingen';
export function hersteld(v: Voorkeuren, deel: HerstelDeel): Voorkeuren {
  return deel === 'meldingen' ? { ...v, meldingen: MELDINGEN_STANDAARD } : { ...STANDAARD, meldingen: v.meldingen };
}

/** Mag dit onderdeel uit? Niet als het het laatste is dat nog aan staat (geen leeg Overzicht). */
export function magUit(v: Voorkeuren, deel: OverzichtDeel): boolean {
  return OVERZICHT_DELEN.some(d => d !== deel && v.overzicht[d]);
}

/** Gebruikt dit account de standaardweergave? (De meldingen hebben een eigen herstelknop.) */
export const isStandaard = (v: Voorkeuren): boolean =>
  JSON.stringify(weergaveNaarOpslag(v)) === JSON.stringify(weergaveNaarOpslag(STANDAARD));

/** Staan de meldingenkeuzes op de standaard? (Een pauze is geen keuze: die loopt vanzelf af.) */
export const meldingenStandaard = (v: Voorkeuren): boolean =>
  MELDING_SLEUTELS.every(k => isPauze(k) || String(v.meldingen[k]) === String(MELDINGEN_STANDAARD[k]));

/** Gewone hoofdschermen: een adres hiervan is geen link naar iets bijzonders (de telefoon onthoudt het gewoon). */
const HOOFDSCHERMEN = new Set(['', 'vandaag', 'agenda', 'boodschappen', 'meer']);

/**
 * Het scherm bij het openen (besluit 20, aangevuld op 25 november 2026, optie a).
 * - Zonder adres (leeg of "#/"): altijd het startscherm.
 * - Met een gewoon hoofdscherm (#/vandaag, #/agenda, #/boodschappen, #/meer): alleen bij een **echte nieuwe start**,
 *   want Safari heropent de laatste pagina en een icoon op het beginscherm bewaart het adres van toen. Herladen houdt het
 *   adres.
 * - Een link naar een item, vakantie, plan, spullen of instellingen, of een uitnodiging: altijd dat adres.
 * Zonder bekende voorkeuren op dit toestel (eerste keer inloggen): niets, dus het adres of het Overzicht.
 */
export function startDoel(hash: string, v: Voorkeuren | null, nieuweStart = false): Startscherm | null {
  if (!v || v.startscherm === 'vandaag') return null;
  const h = hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (h === '') return v.startscherm;
  if (!nieuweStart || !HOOFDSCHERMEN.has(h)) return null;
  // Staat het adres al op het gekozen scherm, dan hoeft er niets te gebeuren.
  const doelAdres = v.startscherm === 'taken' ? 'agenda' : v.startscherm;
  return h === doelAdres && v.startscherm !== 'taken' ? null : v.startscherm;
}

/**
 * Is dit een echte nieuwe start (geen herladen of terug/vooruit)? Een herlaadbeurt houdt het adres. Zonder Navigation
 * Timing (oude browser): geen nieuwe start, dus het adres wint (veilige kant). Een klik op een pushmelding opent een
 * expliciet doel (public/sw.js zet ?van=melding in het adres): ook geen nieuwe start, zodat het startscherm dat doel
 * niet vervangt (review PR #57).
 */
export function isNieuweStart(): boolean {
  try {
    const n = globalThis.performance?.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    if (n?.type !== 'navigate') return false;
    const adres = typeof n.name === 'string' ? n.name : '';
    return !adres || new URL(adres).searchParams.get('van') !== 'melding';
  } catch { return false; }
}

// Het startscherm geldt hoogstens één keer per paginalading: een latere herstart van de schil (na een
// netwerkonderbreking of een ander huishouden) springt nooit alsnog, terwijl iemand al kijkt (review PR #58).
let startGebruikt = false;
export function neemStartBeurt(): boolean {
  if (startGebruikt) return false;
  startGebruikt = true;
  return true;
}
/** Alleen voor tests: een nieuwe paginalading nabootsen. */
export function vergeetStartBeurt(): void { startGebruikt = false; }

// ---------------------------------------------------------------------------------------------
// Cache per account op dit toestel (zoals de huishoudkeuze in lokaal/sessie.ts). Alleen weergavekeuzes, geen inhoud.
// ---------------------------------------------------------------------------------------------
const VOORVOEGSEL = 'thuisplanner-voorkeuren:';

export function leesCache(account: string): Voorkeuren | null {
  try {
    const t = globalThis.localStorage?.getItem(VOORVOEGSEL + account);
    return t ? uitOpslag(JSON.parse(t)) : null;
  } catch { return null; }
}

export function bewaarCache(account: string, v: Voorkeuren): void {
  try { globalThis.localStorage?.setItem(VOORVOEGSEL + account, JSON.stringify(naarOpslag(v))); } catch { /* geen opslag: volgende start de standaard */ }
}

/** Bij uitloggen: de voorkeuren van alle accounts van dit toestel weg. */
export function vergeetCaches(): void {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return;
    const weg: string[] = [];
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k?.startsWith(VOORVOEGSEL)) weg.push(k); }
    weg.forEach(k => ls.removeItem(k));
  } catch { /* niets te wissen */ }
}
