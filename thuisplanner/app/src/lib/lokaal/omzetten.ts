// Lokale Supabase-modus: rijen van de server (via de sync-module) omzetten naar de typen van de app, en
// terug. Pure functies, los getest (tests/omzetten.test.ts).
//
// Privacy: wat de server niet teruggeeft, kan hier ook niet ontstaan. Een privé-afspraak van een ander
// komt als `is_busy` zonder titel, plek, notities en voorbereiding binnen (RLS, gate 9); de app maakt
// daar een afspraak zonder die velden van, die elk scherm als "Bezet" toont.
import type {
  AfspraakRij, BoodschapRij, LidRij, NieuweAfspraak, PakitemRij, PaklijstRij, PlanOnderdeelRij, PlanRij, TaakKeerRij, TaakRij, TaakZichtbaarheid, Toestand, Uitzondering,
  VakantieKoppelingRij, VakantieRij,
} from '../../../../sync/thuisplanner-sync.js';
import type { Afspraak, Boodschap, Frequentie, HerhaalTaak, Huishouden, Item, KeerAfwijking, Lid, Pakitem, Paklijst, Plan, PlanOnderdeel, SyncVelden, Taak, TaakMoment, Vakantie, VakantieKoppeling } from '../types';

const NAAR_FREQ: Record<string, Frequentie> = { daily: 'dagelijks', weekly: 'wekelijks', monthly: 'maandelijks', yearly: 'jaarlijks' };
const VAN_FREQ: Record<Frequentie, string> = { dagelijks: 'daily', wekelijks: 'weekly', maandelijks: 'monthly', jaarlijks: 'yearly' };

// P7c: de Engelse code van de database en de Nederlandse naam in de app, op één plek (één op één, zie §3.1).
const NAAR_MOMENT: Readonly<Record<TaakZichtbaarheid, TaakMoment>> = {
  immediately: 'direct', month: 'maand', two_weeks: 'twee-weken', week: 'week', day: 'dag', departure: 'vertrek', trip_only: 'alleen-vakantie',
};
export const VAN_MOMENT: Readonly<Record<TaakMoment, TaakZichtbaarheid>> = {
  direct: 'immediately', maand: 'month', 'twee-weken': 'two_weeks', week: 'week', dag: 'day', vertrek: 'departure', 'alleen-vakantie': 'trip_only',
};
/** Een code van de server als keuze; een onbekende code (bijvoorbeeld van een nieuwere app) als null: dan wordt niets verborgen. */
export const naarMoment = (c: string | null | undefined): TaakMoment | null => (c && Object.hasOwn(NAAR_MOMENT, c) ? NAAR_MOMENT[c as TaakZichtbaarheid] : null);

const tijd = (t: string | null | undefined) => (t ? t.slice(0, 5) : undefined);

function syncStaat(r: { wachtend?: boolean; onzeker?: boolean; geweigerd?: boolean; inhoudNietBewaard?: boolean }): SyncVelden['sync'] {
  if (r.inhoudNietBewaard) return 'zonder-inhoud';
  if (r.geweigerd) return 'geweigerd';
  if (r.onzeker) return 'onzeker';
  if (r.wachtend) return 'wachtend';
  return undefined;
}

/** Kleuren uit het ontwerp (app.css), op volgorde van de leden; een eigen kleur van de server gaat voor. */
const LIDKLEUREN = ['var(--lid-1)', 'var(--lid-2)', 'var(--lid-3)', 'var(--lid-4)'];

export function naarLeden(rijen: LidRij[]): Lid[] {
  return rijen.filter(l => l.status === 'active').map((l, i) => ({
    id: l.id,
    naam: l.display_name,
    soort: l.kind === 'child' ? 'kind' : 'volwassene',
    kleur: l.color ?? LIDKLEUREN[i % LIDKLEUREN.length],
    heeftAccount: l.has_account,
  }));
}

export function naarAfspraak(r: AfspraakRij, uitzonderingen: Map<string, string[]>): Afspraak {
  const a: Afspraak = {
    id: r.id,
    soort: 'afspraak',
    datum: r.start_date ?? '',
    start: tijd(r.start_time),
    eind: tijd(r.end_time),
    wie: r.participant_ids ?? [],
    eigenaar: r.owner_member_id ?? '',
    zichtbaarheid: r.visibility === 'private' ? 'prive' : 'huishouden',
    versie: r.version,
    sync: syncStaat(r),
  };
  // Alleen wat de server teruggeeft: bij "bezet" zijn deze velden leeg.
  if (!r.is_busy) {
    if (r.title) a.titel = r.title;
    if (r.location) a.plek = r.location;
    if (r.preparation) a.voorbereiding = r.preparation;
    if (r.notes) a.notities = r.notes;
  }
  if (r.end_date && r.start_date && r.end_date > r.start_date) a.eindDatum = r.end_date;
  if (r.recurrence_freq && NAAR_FREQ[r.recurrence_freq]) {
    a.herhaling = { freq: NAAR_FREQ[r.recurrence_freq], tot: r.recurrence_until ?? null, uitzonderingen: uitzonderingen.get(r.id) ?? [] };
  }
  if (r.series_id) { a.reeksId = r.series_id; a.origineleDatum = r.original_date ?? undefined; }
  return a;
}

// Zonder bewaarde inhoud (P1, na een herstart): een vaste naam; het label "inhoud niet op dit toestel" zegt waarom.
export const ZONDER_INHOUD = { taak: 'Taak', boodschap: 'Boodschap' } as const;

export function naarTaak(r: TaakRij): Taak {
  return {
    id: r.id, soort: 'taak', titel: r.title ?? ZONDER_INHOUD.taak, datum: r.due_date ?? null, voor: r.assignee_member_id ?? null,
    klaar: !!r.done_on, klaarOp: r.done_on ?? null, versie: r.version, sync: syncStaat(r), vakantieId: r.trip_id ?? null,
    // Alleen met Mijn spullen (de sync vraagt possession_id dan op): anders ontbreekt het veld, en blijft het zo.
    ...(r.possession_id !== undefined ? { spulId: r.possession_id } : {}),
    // Alleen met Plannen (de sync vraagt de planvelden dan op): anders ontbreken de velden, en blijven ze zo.
    ...(r.plan_id !== undefined ? { planId: r.plan_id, onderdeelId: r.plan_section_id ?? null, bezig: !!r.started_on && !r.done_on } : {}),
    // P7c: de afwijking per taak (null = volg de vakantie). Ontbreekt de kolom in de rij, dan ontbreekt ook het veld.
    ...(r.trip_visibility !== undefined ? { inAgenda: naarMoment(r.trip_visibility) } : {}),
    // Een losgemaakte keer van een herhalende taak (alleen met de optie herhaaltaken).
    ...(r.series_task_id ? { reeksId: r.series_task_id } : {}),
  };
}

// ---- Herhalende taken (besluit 15; alleen met de optie herhaaltaken) ----
const NAAR_STAAT: Record<TaakKeerRij['state'], KeerAfwijking['staat']> = { open: 'open', done: 'gedaan', skipped: 'overgeslagen', detached: 'losgemaakt' };
export function naarHerhaalTaak(r: TaakRij, keren: readonly TaakKeerRij[]): HerhaalTaak {
  return {
    id: r.id, soort: 'taakreeks', titel: r.title ?? ZONDER_INHOUD.taak, datum: r.due_date!, voor: r.assignee_member_id ?? null,
    regel: { freq: r.recurrence_freq!, interval: r.recurrence_interval ?? 1, until: r.recurrence_until ?? null,
      ...(r.recurrence_byday?.length ? { byday: r.recurrence_byday } : {}) },
    afwijkingen: keren.filter(k => k.task_id === r.id).map(k => ({ datum: k.occurrence_date, staat: NAAR_STAAT[k.state], klaarOp: k.done_on,
      ...(k.wachtend ? { wachtend: true } : {}) })),
    versie: r.version, sync: syncStaat(r), ...(r.possession_id !== undefined ? { spulId: r.possession_id } : {}),
  };
}
/** De velden van een reeks voor de server: de taakvelden, de regel, en geen eigen vinkje. */
export const naarReeksVelden = (t: HerhaalTaak) => ({
  title: t.titel, due_date: t.datum, assignee_member_id: t.voor, ...(t.spulId !== undefined ? { possession_id: t.spulId } : {}),
  recurrence_freq: t.regel.freq, recurrence_interval: t.regel.interval ?? 1, recurrence_byday: t.regel.byday?.length ? t.regel.byday : null,
  recurrence_until: t.regel.until ?? null,
});
/** Herhaalt niet meer: de vier velden samen leeg. */
export const ZONDER_HERHALING = { recurrence_freq: null, recurrence_interval: null, recurrence_byday: null, recurrence_until: null } as const;

export function naarBoodschap(r: BoodschapRij): Boodschap {
  return { id: r.id, soort: 'boodschap', naam: r.name ?? ZONDER_INHOUD.boodschap, afgevinkt: !!r.checked_at,
    ...(r.deferred ? { later: true } : {}), versie: r.version, sync: syncStaat(r) };
}

export function uitzonderingenPerReeks(rijen: Uitzondering[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const u of rijen) m.set(u.series_id, [...(m.get(u.series_id) ?? []), u.occurrence_date]);
  return m;
}

/** Alle items van de app uit de toestand van de sync-module. */
export function naarItems(t: Pick<Toestand, 'afspraken' | 'taken' | 'boodschappen' | 'uitzonderingen'> & Partial<Pick<Toestand, 'taakKeren'>>): Item[] {
  const u = uitzonderingenPerReeks(t.uitzonderingen ?? []);
  return [
    ...t.afspraken.filter(a => a.start_date || a.inhoudNietBewaard).map(a => naarAfspraak(a, u)),
    ...t.taken.map(r => (r.recurrence_freq && r.due_date ? naarHerhaalTaak(r, t.taakKeren ?? []) : naarTaak(r))),
    ...t.boodschappen.map(naarBoodschap),
  ];
}

export function naarHuishouden(t: Pick<Toestand, 'leden' | 'lid'>, naam: string): Huishouden {
  return { naam, leden: naarLeden(t.leden), ik: t.lid?.member_id ?? '' };
}

/**
 * Een afspraak uit het venster als invoer voor save_event (nieuw: zonder versie; bijwerken: met versie).
 * Volledig: elk veld dat save_event overschrijft, komt hier uit de afspraak, ook velden die het venster niet
 * toont (notities, einddatum). Zo wist alleen de titel aanpassen nooit iets anders.
 */
export function naarNieuweAfspraak(a: Afspraak, versie: number | null): NieuweAfspraak {
  return {
    id: versie === null ? undefined : a.id,
    version: versie,
    start_date: a.datum,
    start_time: a.start ?? null,
    end_date: a.eindDatum && a.eindDatum > a.datum ? a.eindDatum : null,
    end_time: a.start ? a.eind ?? null : null,
    visibility: a.zichtbaarheid === 'prive' ? 'private' : 'household',
    title: a.titel ?? '',
    location: a.plek ?? null,
    preparation: a.voorbereiding ?? null,
    notes: a.notities ?? null,
    participant_ids: a.wie,
    recurrence_freq: a.herhaling ? VAN_FREQ[a.herhaling.freq] : null,
    recurrence_until: a.herhaling?.tot ?? null,
  };
}

/**
 * Velden voor een taak (toevoegen of bijwerken). De vakantie (trip_id) alleen als het veld bestaat: een formulier zonder
 * vakantieveld laat een bestaande koppeling dan staan.
 */
export function naarTaakVelden(t: Taak): { title: string; due_date: string | null; assignee_member_id: string | null; trip_id?: string | null; possession_id?: string | null;
  plan_id?: string | null; plan_section_id?: string | null; started_on?: string | null; trip_visibility?: TaakZichtbaarheid | null } {
  return { title: t.titel, due_date: t.datum, assignee_member_id: t.voor, ...(t.vakantieId !== undefined ? { trip_id: t.vakantieId } : {}),
    // Het spul (Mijn spullen) ook alleen als het veld bestaat: een formulier zonder spulveld laat de koppeling staan.
    ...(t.spulId !== undefined ? { possession_id: t.spulId } : {}),
    // Plannen ook alleen als het veld bestaat (anders blijft een koppeling staan, en vraagt de app niets wat de database
    // zonder de migratie niet kent). Bezig wordt een datum; afvinken maakt die op de server leeg.
    ...(t.planId !== undefined ? { plan_id: t.planId, plan_section_id: t.planId ? t.onderdeelId ?? null : null } : {}),
    ...(t.bezig !== undefined ? { started_on: t.bezig && !t.klaar ? lokaleDag() : null } : {}),
    // P7c: de afwijking alleen als het veld bestaat (een formulier zonder dit veld laat de keuze staan).
    ...(t.inAgenda !== undefined ? { trip_visibility: t.inAgenda ? VAN_MOMENT[t.inAgenda] : null } : {}) };
}

const lokaleDag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---- Plannen (besluit 18) ----
export function naarPlan(r: PlanRij): Plan {
  const p: Plan = { id: r.id, titel: r.title, einddatum: r.due_date ?? null, wie: r.member_ids ?? [], afgerondOp: r.closed_on ?? null,
    versie: r.version, sync: syncStaat(r) };
  if (r.description) p.omschrijving = r.description;
  return p;
}
export function naarPlanVelden(p: Omit<Plan, 'id'>): { title: string; description: string | null; due_date: string | null; member_ids: string[]; closed_on: string | null } {
  return { title: p.titel, description: p.omschrijving ?? null, due_date: p.einddatum, member_ids: p.wie, closed_on: p.afgerondOp ?? null };
}
export function naarOnderdeel(r: PlanOnderdeelRij): PlanOnderdeel {
  return { id: r.id, planId: r.plan_id, naam: r.name, volgorde: r.position, versie: r.version, sync: syncStaat(r) };
}

// ---- F8 Vakanties ----
export function naarVakantie(r: VakantieRij): Vakantie {
  const v: Vakantie = { id: r.id, naam: r.name ?? 'Vakantie', vertrek: r.start_date ?? null, terug: r.end_date ?? null, versie: r.version, sync: syncStaat(r) };
  if (r.destination) v.bestemming = r.destination;
  if (r.notes) v.notities = r.notes;
  // P7c: zonder (bekende) waarde ontbreekt het veld; de app rekent dan met 'direct', precies het gedrag van vóór de migratie.
  const m = naarMoment(r.task_visibility);
  if (m) v.takenInAgenda = m;
  return v;
}

/** Zonder vakantie (inhoud niet op dit toestel, P1) hoort een pakitem bij geen paklijst: dan staat het alleen in Meer. */
export function naarPakitem(r: PakitemRij): Pakitem | null {
  if (!r.trip_id || r.name == null) return null;
  // Een item van een extra lijst (§20) hoort bij die lijst, nooit bij Gezamenlijk.
  return { id: r.id, vakantieId: r.trip_id, lid: r.list_id ? null : r.member_id ?? null, lijst: r.list_id ?? null, naam: r.name, ingepakt: !!r.packed_at,
    ingepaktOp: r.packed_at ?? null, ingepaktDoor: r.packed_by_member_id ?? null, versie: r.version, sync: syncStaat(r) };
}

/** Een extra inpaklijst; zonder inhoud op dit toestel (P1) of zonder vakantie: niet tonen. */
export function naarPaklijst(r: PaklijstRij): Paklijst | null {
  if (!r.trip_id || r.name == null) return null;
  return { id: r.id, vakantieId: r.trip_id, naam: r.name, versie: r.version, sync: syncStaat(r) };
}

export function naarKoppeling(r: VakantieKoppelingRij): VakantieKoppeling {
  return { id: r.id, vakantieId: r.trip_id, boodschapId: r.shopping_item_id, afgehandeld: !!r.settled_at, versie: r.version };
}

/** Vakanties, paklijsten en koppelingen uit de toestand van de sync-module. */
export function naarVakantieGegevens(t: Pick<Toestand, 'vakanties' | 'pakitems' | 'vakantieKoppelingen'> & Partial<Pick<Toestand, 'paklijsten'>>):
  { vakanties: Vakantie[]; pakitems: Pakitem[]; paklijsten: Paklijst[]; koppelingen: VakantieKoppeling[] } {
  const paklijsten = (t.paklijsten ?? []).map(naarPaklijst).filter((l): l is Paklijst => l !== null);
  const bekend = new Set(paklijsten.map(l => l.id));
  return {
    vakanties: (t.vakanties ?? []).filter(v => !v.inhoudNietBewaard).map(naarVakantie),
    // Een item van een lijst die (nog) niet bekend is, verschijnt niet: nooit als Gezamenlijk.
    pakitems: (t.pakitems ?? []).map(naarPakitem).filter((p): p is Pakitem => p !== null && (!p.lijst || bekend.has(p.lijst))),
    paklijsten,
    koppelingen: (t.vakantieKoppelingen ?? []).map(naarKoppeling),
  };
}
