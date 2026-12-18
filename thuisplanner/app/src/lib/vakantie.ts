// F8 Vakanties: rekenregels voor de schermen (docs/thuisplanner-vakanties.md §6.5). Pure functies, los getest
// (tests/vakantie.test.ts). Dezelfde regel voor "voorbij" als de sync-module (laatsteDag/vakantieVoorbij), zodat het
// scherm en het ophalen van paklijsten het altijd eens zijn.
import { plusDagen, vanDatum, verschilInDagen } from './datum';
import type { Datum, Huishouden, LidId, PakDoel, Pakitem, Paklijst, Taak, TaakMoment, Vakantie, VakantieKoppeling } from './types';

const KORTE_MAANDEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** De laatste dag: de terugdatum, of zonder terugdatum vertrek + 13 (hoogstens 14 dagen); zonder datum null. */
export function laatsteDag(v: Pick<Vakantie, 'vertrek' | 'terug'>): Datum | null {
  if (!v.vertrek) return null;
  return v.terug ?? plusDagen(v.vertrek, 13);
}

export type Fase = 'komend' | 'nu' | 'eerder';

/** Komend (geen datum, of vertrek na vandaag), nu (vertrek ≤ vandaag ≤ laatste dag) of eerder. */
export function fase(v: Pick<Vakantie, 'vertrek' | 'terug'>, vandaag: Datum): Fase {
  if (!v.vertrek || v.vertrek > vandaag) return 'komend';
  const l = laatsteDag(v)!;
  return l >= vandaag ? 'nu' : 'eerder';
}

export const isVoorbij = (v: Pick<Vakantie, 'vertrek' | 'terug'>, vandaag: Datum) => fase(v, vandaag) === 'eerder';

/** "Nog 9 dagen", "Morgen", "Vandaag vertrek", "Dag 3 van 15", "Dag 3", "Afgelopen"; zonder datum null. */
export function aftelling(v: Pick<Vakantie, 'vertrek' | 'terug'>, vandaag: Datum): string | null {
  if (!v.vertrek) return null;
  const tot = verschilInDagen(vandaag, v.vertrek);
  if (tot > 1) return `Nog ${tot} dagen`;
  if (tot === 1) return 'Morgen';
  if (tot === 0) return 'Vandaag vertrek';
  if (fase(v, vandaag) === 'eerder') return 'Afgelopen';
  const dag = -tot + 1;
  return v.terug ? `Dag ${dag} van ${verschilInDagen(v.vertrek, v.terug) + 1}` : `Dag ${dag}`;
}

/** Voor de kaart op Vandaag en de rij in Meer: "over 9 dagen", "morgen", "vandaag vertrek", "dag 3 van 15". */
export function wanneerKort(v: Pick<Vakantie, 'vertrek' | 'terug'>, vandaag: Datum): string | null {
  const a = aftelling(v, vandaag);
  if (!a) return null;
  if (a.startsWith('Nog ')) return 'over ' + a.slice(4);
  return a.charAt(0).toLowerCase() + a.slice(1);
}

/** Een kleine voorkeur per toestel (laatste onderdeel, laatste persoon). Nooit gedeelde gegevens; mag ontbreken. */
export function leesVoorkeur(sleutel: string): string | null {
  try { return globalThis.localStorage?.getItem(`thuisplanner-vakantie:${sleutel}`) ?? null; } catch { return null; }
}
export function zetVoorkeur(sleutel: string, waarde: string): void {
  try { globalThis.localStorage?.setItem(`thuisplanner-vakantie:${sleutel}`, waarde); } catch { /* geen opslag: geen voorkeur */ }
}

/** "12 jul", met jaar als dat niet het jaar van vandaag is. */
function kort(d: Datum, vandaag: Datum, metJaar: boolean): string {
  const x = vanDatum(d);
  return `${x.getDate()} ${KORTE_MAANDEN[x.getMonth()]}` + (metJaar || d.slice(0, 4) !== vandaag.slice(0, 4) ? ` ${x.getFullYear()}` : '');
}

/** "12–26 jul", "28 jul – 3 aug", "vertrek 27 dec", "nog geen datum". */
export function periode(v: Pick<Vakantie, 'vertrek' | 'terug'>, vandaag: Datum): string {
  if (!v.vertrek) return 'nog geen datum';
  if (!v.terug) return `vertrek ${kort(v.vertrek, vandaag, false)}`;
  const a = vanDatum(v.vertrek), b = vanDatum(v.terug);
  const anderJaar = v.terug.slice(0, 4) !== vandaag.slice(0, 4) || v.vertrek.slice(0, 4) !== v.terug.slice(0, 4);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()}–${kort(v.terug, vandaag, anderJaar)}`;
  }
  return `${kort(v.vertrek, vandaag, v.vertrek.slice(0, 4) !== v.terug.slice(0, 4))} – ${kort(v.terug, vandaag, anderJaar)}`;
}

/** Nu, komend (op vertrek, zonder datum achteraan) en eerder (nieuwste eerst). */
export function groepen(vakanties: Vakantie[], vandaag: Datum): { nu: Vakantie[]; komend: Vakantie[]; eerder: Vakantie[] } {
  const op = (a: Vakantie, b: Vakantie) => (a.vertrek ?? '9999') < (b.vertrek ?? '9999') ? -1 : (a.vertrek ?? '9999') > (b.vertrek ?? '9999') ? 1 : a.naam.localeCompare(b.naam);
  return {
    nu: vakanties.filter(v => fase(v, vandaag) === 'nu').sort(op),
    komend: vakanties.filter(v => fase(v, vandaag) === 'komend').sort(op),
    eerder: vakanties.filter(v => fase(v, vandaag) === 'eerder').sort((a, b) => -op(a, b)),
  };
}

/** De vakantie voor de kaart op Vandaag: een lopende, anders de eerstvolgende die binnen 14 dagen begint. */
export function vakantieVoorVandaag(vakanties: Vakantie[], vandaag: Datum): Vakantie | undefined {
  const { nu, komend } = groepen(vakanties, vandaag);
  if (nu.length) return nu[0];
  return komend.find(v => v.vertrek && verschilInDagen(vandaag, v.vertrek) <= 14);
}

/** In de laatste week vóór vertrek (en op de vertrekdag) is inpakken de hoofdtaak (U4). */
export const INPAKKEN_VANAF = 7;
export function bijnaVertrek(v: Pick<Vakantie, 'vertrek'>, vandaag: Datum): boolean {
  if (!v.vertrek) return false;
  const tot = verschilInDagen(vandaag, v.vertrek);
  return tot >= 0 && tot <= INPAKKEN_VANAF;
}
/** De vakantiekaart op het Overzicht: vlak voor vertrek opent de vakantie op Inpakken; anders op het laatst gekozen onderdeel. */
export function kaartOnderdeel(v: Pick<Vakantie, 'vertrek'>, vandaag: Datum): void {
  if (bijnaVertrek(v, vandaag)) zetVoorkeur('onderdeel', 'inpakken');
}

/** Vakanties op deze dag (de Agenda). Zonder terugdatum alleen de vertrekdag. */
export function vakantiesOp(vakanties: Vakantie[], datum: Datum): { v: Vakantie; vertrek: boolean }[] {
  return vakanties
    .filter(v => v.vertrek && (v.terug ? v.vertrek <= datum && datum <= v.terug : v.vertrek === datum))
    .map(v => ({ v, vertrek: !v.terug }));
}

/** Zelfde sleutel als de server (name_key): zonder hoofdletters en overbodige spaties. */
export const pakSleutel = (naam: string) => naam.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nl');

// ---- Waar een pakitem hoort (PakDoel): een lid, Gezamenlijk (null) of een extra lijst ({ lijst }) ----
/** Het doel van een pakitem. Gezamenlijk = geen lid én geen lijst. */
export const doelVan = (p: Pick<Pakitem, 'lid' | 'lijst'>): PakDoel => (p.lijst ? { lijst: p.lijst } : p.lid ?? null);
/** Een vaste tekst per doel: voor sleutels, de bewaarde keuze en vergelijken. */
export const doelSleutel = (d: PakDoel): string => (d === null ? 'gezamenlijk' : typeof d === 'object' ? `lijst:${d.lijst}` : d);
export const zelfdeDoel = (a: PakDoel, b: PakDoel) => doelSleutel(a) === doelSleutel(b);
export const inDoel = (p: Pick<Pakitem, 'lid' | 'lijst'>, d: PakDoel) => zelfdeDoel(doelVan(p), d);
/** lid en lijst van een pakitem bij dit doel (nooit allebei). */
export const doelVelden = (d: PakDoel): { lid: LidId | null; lijst: string | null } =>
  (d && typeof d === 'object' ? { lid: null, lijst: d.lijst } : { lid: d ?? null, lijst: null });

/** Staat deze tekst al in deze lijst (bij die persoon, Gezamenlijk of die extra lijst) in deze vakantie? */
export function alOpPaklijst(pakitems: Pakitem[], vakantieId: string, doel: PakDoel, naam: string, behalve?: string): boolean {
  const k = pakSleutel(naam);
  return pakitems.some(p => p.id !== behalve && p.vakantieId === vakantieId && inDoel(p, doel) && pakSleutel(p.naam) === k);
}

export interface PakGroep { doel: PakDoel; sleutel: string; naam: string; kleur?: string; lijst?: Paklijst }
/** De groepen van de paklijst: elk lid, dan Gezamenlijk, dan de extra lijsten van deze vakantie (zoals aangemaakt). */
export function pakGroepen(huishouden: Huishouden, paklijsten: Paklijst[] = [], vakantieId?: string): PakGroep[] {
  return [
    ...huishouden.leden.map(l => ({ doel: l.id as PakDoel, sleutel: l.id, naam: l.naam, kleur: l.kleur })),
    { doel: null, sleutel: 'gezamenlijk', naam: 'Gezamenlijk' },
    ...paklijsten.filter(l => l.vakantieId === vakantieId).map(l => ({ doel: { lijst: l.id }, sleutel: `lijst:${l.id}`, naam: l.naam, lijst: l })),
  ];
}

/** Voor wie of wat: de naam van een lid, "Gezamenlijk" of de naam van een extra lijst. */
export function groepNaam(huishouden: Huishouden, doel: PakDoel, paklijsten: Paklijst[] = []): string {
  if (doel && typeof doel === 'object') return paklijsten.find(l => l.id === doel.lijst)?.naam ?? 'een lijst';
  return doel ? huishouden.leden.find(l => l.id === doel)?.naam ?? 'iemand' : 'Gezamenlijk';
}

/**
 * Mag dit de naam van een extra lijst worden? Niet leeg, niet de naam van een lid of "Gezamenlijk" (besluit 22 oktober
 * 2026) en niet al een lijst bij deze vakantie. Geeft een melding of null. Dezelfde regels als de server.
 */
export function paklijstNaamFout(naam: string, huishouden: Huishouden, paklijsten: Paklijst[], vakantieId: string, behalve?: string): string | null {
  const k = pakSleutel(naam);
  if (!k) return 'Geef de lijst een naam.';
  if (k.length > 40) return 'Hoogstens 40 tekens.';
  if (k === 'gezamenlijk' || huishouden.leden.some(l => pakSleutel(l.naam) === k)) return 'Die naam hoort al bij iemand uit het huishouden of bij Gezamenlijk.';
  const al = paklijsten.find(l => l.vakantieId === vakantieId && l.id !== behalve && pakSleutel(l.naam) === k);
  return al ? `Er is al een lijst "${al.naam}".` : null;
}

/**
 * Voor welke vakanties is deze boodschap nu nodig? Alleen actuele koppelingen (niet afgehandeld) van vakanties die niet
 * voorbij zijn: oude koppelingen van een hergebruikte boodschap verschijnen niet opnieuw (§6.2).
 */
export function vakantiesVoorBoodschap(boodschapId: string, koppelingen: VakantieKoppeling[], vakanties: Vakantie[], vandaag: Datum): Vakantie[] {
  const ids = new Set(koppelingen.filter(k => k.boodschapId === boodschapId && !k.afgehandeld).map(k => k.vakantieId));
  return vakanties.filter(v => ids.has(v.id) && !isVoorbij(v, vandaag));
}

/**
 * Bronnen om een paklijst van over te nemen, beste eerst: de laatste vakantie waar je echt geweest bent (afgelopen, nieuwste
 * eerst), dan de andere vakanties (nieuwste eerst). heeftLijst: is de paklijst hier bekend en niet leeg (in de lokale
 * modus wordt een afgelopen paklijst pas bij openen opgehaald; die telt dan toch mee).
 */
export function overneemBronnen(vakanties: Vakantie[], naar: string, vandaag: Datum, heeftLijst: (id: string) => boolean): Vakantie[] {
  const nieuwsteEerst = (a: Vakantie, b: Vakantie) => ((b.vertrek ?? '') < (a.vertrek ?? '') ? -1 : (b.vertrek ?? '') > (a.vertrek ?? '') ? 1 : 0);
  const anders = vakanties.filter(v => v.id !== naar);
  const eerder = anders.filter(v => isVoorbij(v, vandaag)).sort(nieuwsteEerst);
  const rest = anders.filter(v => !isVoorbij(v, vandaag)).sort(nieuwsteEerst);
  // Afgelopen vakanties altijd (hun paklijst kan nog onbekend zijn), die met een bekende lijst eerst; komende alleen met een lijst.
  return [...eerder.filter(v => heeftLijst(v.id)), ...eerder.filter(v => !heeftLijst(v.id)), ...rest.filter(v => heeftLijst(v.id))];
}

/** Een vakantie zoals je hem kunt kiezen bij een taak: komend of lopend (plus de huidige keuze). */
export function kiesbareVakanties(vakanties: Vakantie[], vandaag: Datum, huidig?: string | null): Vakantie[] {
  const { nu, komend } = groepen(vakanties, vandaag);
  const lijst = [...nu, ...komend];
  const h = huidig ? vakanties.find(v => v.id === huidig) : undefined;
  return h && !lijst.includes(h) ? [...lijst, h] : lijst;
}

// ---- P7c: wanneer vakantietaken zichtbaar worden (docs/thuisplanner-vakantietaken-zichtbaarheid.md §4.3) ----
//
// Twee lagen, bewust gescheiden (K5):
//  1. Gedeelde relevantie (taakSoort): in welke soort een taak valt. Hangt alleen af van gedeelde gegevens (taak,
//     vakantie) en vandaag, dus is voor elk lid van het huishouden gelijk. Zegt niets over tonen of verbergen.
//  2. Weergave (TaakWeergave, toonInLijst): welke soorten een scherm in zijn algemene lijsten zet. In P7c alleen een vaste
//     standaard in de code (TAAKWEERGAVE_STANDAARD); later kan dat een persoonlijke instelling worden (besluit 20, §4.7),
//     zonder de rekenregel of de schermen opnieuw te bouwen.

/** De zeven keuzes, in de volgorde van de knoppen. */
export const MOMENTEN: readonly TaakMoment[] = ['direct', 'maand', 'twee-weken', 'week', 'dag', 'vertrek', 'alleen-vakantie'];
/** Een knop in het keuzepaneel (kort, zodat ze op 320 px passen). */
export const MOMENT_KNOP: Readonly<Record<TaakMoment, string>> = {
  direct: 'Direct', maand: '1 maand', 'twee-weken': '2 weken', week: '1 week', dag: '1 dag', vertrek: 'Op de vertrekdag', 'alleen-vakantie': 'Alleen bij de vakantie',
};
/** De keuze in een regel van het taakvenster ("2 weken ervoor"). */
export const MOMENT_NAAM: Readonly<Record<TaakMoment, string>> = {
  direct: 'Direct', maand: '1 maand ervoor', 'twee-weken': '2 weken ervoor', week: '1 week ervoor', dag: '1 dag ervoor', vertrek: 'Op de vertrekdag', 'alleen-vakantie': 'Alleen bij de vakantie',
};
/** De keuze in de regel van het blok Voorbereidingen (besluit Bas, 30 november 2026: "Vakantietaken in Agenda en Overzicht ·
 * 2 weken vóór vertrek"; geen "Zichtbaar", K4 blijft staan). */
export const MOMENT_REGEL: Readonly<Record<TaakMoment, string>> = {
  direct: 'direct', maand: '1 maand vóór vertrek', 'twee-weken': '2 weken vóór vertrek', week: '1 week vóór vertrek',
  dag: '1 dag vóór vertrek', vertrek: 'op de vertrekdag', 'alleen-vakantie': 'alleen bij de vakantie',
};
export const MOMENT_REGEL_KOP = 'Vakantietaken in Agenda en Overzicht';
/** De standaard van de database voor een nieuwe vakantie (B2); de demo doet hetzelfde. Bestaande vakanties: 'direct' (B3). */
export const MOMENT_NIEUWE_VAKANTIE: TaakMoment = 'twee-weken';

/** De keuze van de vakantie; een rij zonder waarde (van vóór de migratie) geldt als 'direct': precies het oude gedrag. */
export const momentVanVakantie = (v: Pick<Vakantie, 'takenInAgenda'>): TaakMoment => v.takenInAgenda ?? 'direct';
/** De keuze die voor deze taak geldt: haar eigen afwijking, anders die van de vakantie. */
export const momentVanTaak = (t: Pick<Taak, 'inAgenda'>, v: Pick<Vakantie, 'takenInAgenda'>): TaakMoment => t.inAgenda ?? momentVanVakantie(v);

/** Een kalendermaand terug: 31 maart → 28 of 29 februari, 31 mei → 30 april, 15 januari → 15 december ervoor. */
export function minMaand(d: Datum): Datum {
  const [j, m, dag] = d.split('-').map(Number);
  const nj = m === 1 ? j - 1 : j, nm = m === 1 ? 12 : m - 1;
  const laatste = new Date(Date.UTC(nj, nm, 0)).getUTCDate();
  return `${String(nj).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(dag, laatste)).padStart(2, '0')}`;
}

const DAGEN_VOOR: Readonly<Record<'twee-weken' | 'week' | 'dag' | 'vertrek', number>> = { 'twee-weken': 14, week: 7, dag: 1, vertrek: 0 };

/**
 * Vanaf welke dag is een vakantietaak zonder datum actueel? 'altijd' (direct), een datum, of null: nooit vanzelf (alleen bij
 * de vakantie, of een relatieve keuze zonder vertrekdatum; die wacht tot er een vertrek is, B4). Elke keer opnieuw berekend:
 * verschuift het vertrek, dan schuift dit mee.
 */
export function actueelVanaf(m: TaakMoment, v: Pick<Vakantie, 'vertrek'>): Datum | 'altijd' | null {
  if (m === 'direct') return 'altijd';
  if (m === 'alleen-vakantie' || !v.vertrek) return null;
  return m === 'maand' ? minMaand(v.vertrek) : plusDagen(v.vertrek, -DAGEN_VOOR[m]);
}

/** Waar een taak voor de algemene takenlijsten bij hoort. Dezelfde uitkomst voor elk lid (geen account of voorkeur als invoer). */
export type TaakSoort =
  | 'met-datum'            // eigen datum: altijd op die dag
  | 'zonder-datum'         // gewone taak zonder datum (ook: de vakantie is verwijderd of onbekend op dit toestel)
  | 'plan-zonder-datum'    // taak uit een plan, zonder datum
  | 'vakantie-actueel'     // vakantietaak zonder datum, moment bereikt, vakantie niet afgelopen
  | 'vakantie-toekomst'    // vakantietaak zonder datum, moment nog niet bereikt (of alleen bij de vakantie, of geen vertrek)
  | 'vakantie-afgelopen'   // vakantietaak zonder datum, vakantie afgelopen (B8)
  | 'vakantie-datum-later'; // vakantietaak mét eigen datum, later dan de komende 7 dagen, moment nog niet bereikt (besluit Bas 30 nov)

/** Het vangnet (besluit Bas, 30 november 2026): een taak die te laat is, vandaag speelt of binnen zoveel dagen valt, staat
 * altijd in de lijsten, ook als het moment van haar vakantie nog niet bereikt is. Gelijk aan de groep "deze week" van het
 * Overzicht (besluit 19). */
export const VANGNET_DAGEN = 7;

export function taakSoort(t: Pick<Taak, 'datum' | 'planId' | 'vakantieId' | 'inAgenda'>, vakanties: readonly Vakantie[], vandaag: Datum): TaakSoort {
  const v = t.vakantieId && !t.planId ? vakanties.find(x => x.id === t.vakantieId) : undefined;
  if (t.datum) {
    // Besluit Bas (30 november 2026): de keuze van de vakantie geldt in de lijsten ook voor een voorbereiding mét datum.
    // Vangnet: te laat, vandaag en de komende 7 dagen altijd; een afgelopen vakantie verandert een taak met datum niet (B8);
    // een verwijderde of onbekende vakantie verbergt nooit. In Dag, Week en Maand staat een taak met datum altijd op haar dag.
    if (!v || t.datum <= plusDagen(vandaag, VANGNET_DAGEN) || fase(v, vandaag) === 'eerder') return 'met-datum';
    const z = actueelVanaf(momentVanTaak(t, v), v);
    return z === 'altijd' || (z !== null && z <= vandaag) ? 'met-datum' : 'vakantie-datum-later';
  }
  if (t.planId) return 'plan-zonder-datum';
  if (!v) return 'zonder-datum';                       // geen vakantie, of verwijderd/onbekend: nooit wegstoppen
  if (fase(v, vandaag) === 'eerder') return 'vakantie-afgelopen';
  const z = actueelVanaf(momentVanTaak(t, v), v);
  return z === 'altijd' || (z !== null && z <= vandaag) ? 'vakantie-actueel' : 'vakantie-toekomst';
}

/** Welke soorten een scherm in zijn algemene lijsten zet. `met-datum` zit er bewust niet in: die is nooit te verbergen. */
export type TaakWeergave = Readonly<Record<Exclude<TaakSoort, 'met-datum'>, boolean>>;

/** Het gedrag van P7c, voor iedereen gelijk. Later de standaard van persoonlijke instellingen (§4.7). */
export const TAAKWEERGAVE_STANDAARD = {
  agenda: { 'zonder-datum': true, 'plan-zonder-datum': true, 'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false, 'vakantie-datum-later': false },
  overzicht: { 'zonder-datum': true, 'plan-zonder-datum': false, 'vakantie-actueel': true, 'vakantie-toekomst': false, 'vakantie-afgelopen': false, 'vakantie-datum-later': false },
} as const satisfies Record<'agenda' | 'overzicht', TaakWeergave>;

export const toonInLijst = (s: TaakSoort, w: TaakWeergave): boolean => s === 'met-datum' || w[s];

/** "vanaf 28 jun", "op 12 jul", "direct", "alleen hier", "zodra er een vertrekdatum is": wanneer een taak met deze keuze in de Agenda staat. */
export function wanneerInAgenda(m: TaakMoment, v: Pick<Vakantie, 'vertrek'>, vandaag: Datum): string {
  const z = actueelVanaf(m, v);
  if (z === 'altijd') return 'direct';
  if (m === 'alleen-vakantie') return 'alleen hier';
  if (z === null) return 'zodra er een vertrekdatum is';
  return `${m === 'vertrek' ? 'op' : 'vanaf'} ${kort(z, vandaag, false)}`;
}

/**
 * De stille regel onder een open voorbereiding zonder datum in de vakantie (§3.1/§3.2): "in Agenda vanaf 28 jun",
 * "in Agenda op 12 jul", "alleen hier", "in Agenda zodra er een vertrekdatum is". Met een eigen afwijking staat de keuze
 * erachter ("(1 week)"). Null: geen regel (een eigen datum, het moment is bereikt, of de vakantie is afgelopen).
 */
export function inAgendaRegel(t: Pick<Taak, 'datum' | 'planId' | 'vakantieId' | 'inAgenda'>, v: Vakantie, vandaag: Datum): string | null {
  if (taakSoort(t, [v], vandaag) !== 'vakantie-toekomst') return null;
  const m = momentVanTaak(t, v);
  const w = wanneerInAgenda(m, v, vandaag);
  const regel = m === 'alleen-vakantie' ? w : `in Agenda ${w}`;
  return t.inAgenda && m !== 'alleen-vakantie' ? `${regel} (${MOMENT_KNOP[m].toLowerCase()})` : regel;
}

/** De lege tekst in het blok Voorbereidingen: de termijn volgt de keuze van de vakantie (§3.2). */
export function legeVoorbereidingTekst(m: TaakMoment): string {
  const termijn: Record<TaakMoment, string> = {
    direct: 'Het verschijnt ook in de Agenda.', maand: 'Het verschijnt een maand vóór vertrek ook in de Agenda.',
    'twee-weken': 'Het verschijnt twee weken vóór vertrek ook in de Agenda.', week: 'Het verschijnt een week vóór vertrek ook in de Agenda.',
    dag: 'Het verschijnt een dag vóór vertrek ook in de Agenda.', vertrek: 'Het verschijnt op de vertrekdag ook in de Agenda.',
    'alleen-vakantie': 'Het staat alleen hier, niet in de Agenda.',
  };
  return `Wat moet er vóór vertrek gebeuren? ${termijn[m]}`;
}
