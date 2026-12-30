// Thuisplanner · synchronisatielaag (KG-5D). Framework-onafhankelijk: werkt in de browser (demo, later de
// React-app) en in node (tests). Zie docs/thuisplanner-sync.md.
//
// Principes (bouwplan: "Herhaling, synchronisatie en realtime"):
//  - Online eerst. De server is de bron; de client houdt alleen een kopie van wat RLS teruggeeft.
//  - Realtime is alleen een seintje ({t, id, v, op}) op het private kanaal household:<id>:<epoch>. Op een
//    seintje haalt de client opnieuw op via de gewone, met RLS beveiligde weg. Er gaat nooit inhoud door
//    realtime. De kanaalnaam komt van de server (household_channel) en wisselt zodra iemand toegang
//    verliest; dan stapt de client over.
//  - Na (her)verbinden, na "online" en elke 30 s: volledig opnieuw ophalen, per pagina (geen grens van
//    1000 rijen). De cache wordt pas vervangen als alle pagina's binnen zijn.
//  - Elke ophaalronde controleert eerst het lidmaatschap. Is de toegang weg (vertrek, archiveren,
//    huishouden verwijderd), dan wist de client alle gegevens en stopt het kanaal.
//  - Levenscyclus: stop() en verlies van toegang beëindigen de huidige generatie. Een antwoord dat
//    daarna nog binnenkomt (ophalen, schrijven, terugdraaien, kanaalstatus) verandert niets meer en
//    meldt niets meer.
//  - Schrijven met UUID's van de client en met versiecontrole. Een toevoeging is één opdracht met één
//    vaste UUID (de opdrachtidentiteit). Is de uitkomst onbekend (antwoord verloren), dan blijft ze
//    "niet bevestigd" staan tot de server aantoonbaar antwoordt; opnieuw proberen is een expliciete
//    actie op die identiteit, nooit een vergelijking op tekst. Een nieuwe toevoeging met dezelfde inhoud
//    als een onbevestigde vraagt eerst een keuze: opnieuw proberen of bewust nieuw. Opdrachten staan in
//    het geheugen van de pagina (overleeft stop/start en een unmount) en, waar de browser dat toestaat,
//    duurzaam per opdracht in de opslag (overleeft herladen, sluiten en een nieuwe sessie). Er is geen
//    wachtrij voor offline wijzigingen (bouwplan): niets wordt automatisch later verstuurd.
//  - Privacy op het toestel (besluit P1): duurzaam staat standaard alleen de identiteit van een opdracht
//    (soort, UUID, staat, account, huishouden), nooit de inhoud. Na een herstart bevestigt de eerste ophaalronde
//    wat de server al heeft; wat dan nog openstaat, voert de gebruiker opnieuw in onder dezelfde UUID
//    (opnieuwInvoeren), zodat er nooit een tweede ontstaat. Alleen de ontwikkelmodus met fictieve gegevens
//    (besluit P3) bewaart de inhoud ook, met bewaarInhoud: true. Niets wordt ooit stil gewist (P4).
//  - Geen inhoud in logboeken of meldingen: meldingen zijn vaste Nederlandse teksten per foutcode.

const VELDEN_BOODSCHAP = 'id,household_id,name,checked_at,deferred,version,created_at,updated_at';
// trip_visibility (P7c, migratie 20261127120000): de afwijking per taak van wanneer een voorbereiding zonder datum in de
// Agenda staat; null = volg de vakantie. De sync vervoert dit veld alleen; de app rekent (lib/vakantie.ts, taakSoort).
const VELDEN_TAAK = 'id,household_id,title,due_date,assignee_member_id,done_on,done_by_member_id,trip_id,trip_visibility,version,created_at,updated_at';
// F8 Vakanties (V1.2): vakanties, pakitems en koppelingen vakantie–boodschap (docs/thuisplanner-vakanties.md §14).
// task_visibility (P7c): de standaard voor de voorbereidingen van deze vakantie. Ook alleen vervoerd, nooit uitgerekend.
const VELDEN_VAKANTIE = 'id,household_id,name,start_date,end_date,destination,notes,task_visibility,version,created_at,updated_at';
const VELDEN_PAKITEM = 'id,household_id,trip_id,member_id,list_id,name,packed_at,packed_by_member_id,version,created_at,updated_at';
// Extra inpaklijsten (§20): per vakantie, in de volgorde van aanmaken. Een pakitem hoort bij een lid (member_id), bij
// Gezamenlijk (member_id én list_id leeg) of bij een extra lijst (list_id).
const VELDEN_PAKLIJST = 'id,household_id,trip_id,name,version,created_at,updated_at';
const VELDEN_KOPPELING = 'id,household_id,trip_id,shopping_item_id,settled_at,version,created_at,updated_at';
// Mijn spullen & Documenten (besluit 17, migratie 29; docs/thuisplanner-spullen-documenten.md §14). Alleen met de optie
// spullen: true. Persoonlijke rijen van anderen geeft RLS niet terug; owner_user_id is niet leesbaar en wordt niet gevraagd.
const VELDEN_SPUL = 'id,household_id,name,category,brand,model,serial,purchase_date,shop,price_cents,currency,order_number,' +
  'warranty_commercial_until,warranty_extra_until,warranty_extra_provider,notes,visibility,owner_member_id,field_status,version,created_at,updated_at,deleted_at';
const VELDEN_DOCUMENT = 'id,household_id,title,kind,document_date,visibility,owner_member_id,upload_status,storage_path,mime,size_bytes,sha256,' +
  'version,created_at,updated_at,deleted_at';
const VELDEN_DOCKOPPELING = 'id,household_id,document_id,possession_id,version,created_at';
// Plannen (besluit 18, migratie 20261111120000). Alleen met de optie plannen: true. Gedeeld binnen het huishouden.
const VELDEN_PLAN = 'id,household_id,title,description,due_date,member_ids,closed_on,version,created_at,updated_at';
const VELDEN_ONDERDEEL = 'id,household_id,plan_id,name,position,version,created_at,updated_at';
const VELDEN_TAAK_PLAN = ',plan_id,plan_section_id,started_on';
// Evenementen V1 (migratie 20261211120000). Alleen met de optie evenementen: true. Gedeeld binnen het huishouden. De items
// zijn bewust geen taken: ze staan niet in het Overzicht of de Agenda.
const VELDEN_EVENEMENT = 'id,household_id,name,occasion_date,description,archived_on,version,created_at,updated_at';
const VELDEN_EVLIJST = 'id,household_id,occasion_id,name,due_date,position,version,created_at,updated_at';
const VELDEN_EVITEM = 'id,household_id,occasion_id,list_id,name,done_at,done_by_member_id,version,created_at,updated_at';
// Notities (besluit 22, migratie 20261213120000). Alleen met de optie notities: true. Gedeeld of privé: privérijen van
// anderen geeft RLS niet terug. Niets van de inhoud gaat naar de toestelopslag.
const VELDEN_NOTITIE = 'id,household_id,title,body,visibility,owner_member_id,version,created_at,updated_at,deleted_at';
const VELDEN_REGEL = 'id,household_id,note_id,name,position,checked_at,checked_by_member_id,version,created_at,updated_at';
const VELDEN_NOTITIEKOPPELING = 'id,household_id,note_id,target,trip_id,plan_id,version,created_at';
const VELDEN_PIN = 'id,household_id,note_id,member_id,pinned,version';
// De prullenbak: verwijderde spullen en documenten blijven 30 dagen zichtbaar om terug te zetten.
const PRULLENBAK_MS = 30 * 86400000;
// Tabellen waarvan een seintje met een al bekende versie niets hoeft te doen.
const MET_VERSIE = new Set(['shopping_items', 'tasks', 'events', 'trips', 'trip_packing_items', 'trip_shopping_links', 'trip_packing_lists',
  'possessions', 'documents', 'document_links', 'plans', 'plan_sections', 'occasions', 'occasion_lists', 'occasion_items', 'notes', 'note_items', 'note_links']);
const VELDEN_LID = 'id,household_id,display_name,kind,role,status,color,has_account,sort,created_at';
const VELDEN_AFSPRAAK = 'id,household_id,owner_member_id,visibility,start_date,start_time,end_date,end_time,recurrence_freq,' +
  'recurrence_until,series_id,original_date,version,is_busy,title,location,notes,preparation,participant_ids';

export const STATUS = {
  LADEN: 'laden', VERBONDEN: 'verbonden', SYNCHRONISEREN: 'synchroniseren', OFFLINE: 'offline',
  GEEN_TOEGANG: 'geen-toegang', GESTOPT: 'gestopt',
};

const MELDINGEN = {
  conflict: 'Iemand anders heeft dit net aangepast. De nieuwste versie staat nu op je scherm.',
  offline: 'Geen verbinding: je wijziging is niet verstuurd en dus niet opgeslagen.',
  onzeker: 'De verbinding viel weg: het is niet zeker of je wijziging is opgeslagen. Zodra er weer verbinding is, zie je de actuele stand.',
  onbevestigd: 'De verbinding viel weg: het is nog niet bevestigd of dit is opgeslagen. Opnieuw proberen maakt het nooit dubbel.',
  nogOnbevestigd: 'Opnieuw proberen lukte nu niet. Het is nog steeds niet bevestigd of dit is opgeslagen; je invoer blijft bewaard.',
  sessie: 'Je sessie is verlopen. Log opnieuw in en probeer het opnieuw.',
  sessieBewaard: 'Je sessie is verlopen. Log opnieuw in; je invoer blijft bewaard en wordt dan nagekeken.',
  mogelijkDubbel: 'Dit staat al klaar maar is nog niet bevestigd. Kies: opnieuw proberen, of bewust als nieuwe toevoegen.',
  priveNietBewaard: 'De inhoud van deze privé-afspraak is om privacyredenen niet op dit toestel bewaard. Voer hem opnieuw in om hem af te maken.',
  inhoudNietBewaard: 'De inhoud hiervan is om privacyredenen niet op dit toestel bewaard. Voer het opnieuw in om het af te maken; er komt geen tweede bij.',
  overnemenOnzeker: 'De verbinding viel weg tijdens het overnemen. Het is niet zeker of de paklijst is overgenomen. Opnieuw proberen maakt niets dubbel.',
  toegang: 'Je hebt geen toegang (meer) tot dit huishouden.',
  vakantieWeg: 'Deze vakantie bestaat niet meer. De boodschap is niet toegevoegd.',
  paklijstWeg: 'Deze inpaklijst bestaat niet meer (iemand heeft hem verwijderd).',
  evenementWeg: 'Deze lijst of dit evenement bestaat niet meer (iemand heeft het verwijderd).',
  dubbel: 'Dat staat er al.',
  ongeldig: 'Dat kan niet: controleer wat je hebt ingevuld.',
  fout: 'Er ging iets mis. Probeer het opnieuw.',
  // De database kent iets nog niet wat deze app vraagt (een migratie ontbreekt nog, bijvoorbeeld tijdens een uitrol). Tekst
  // van Bas (P7c, 28 november 2026).
  bijwerken: 'Thuisplanner wordt bijgewerkt. Probeer het later opnieuw.',
};

// Onbekende uitkomst: het verzoek kan de server hebben bereikt, maar er kwam geen (bruikbaar) antwoord
// terug (netwerkfout, verbroken verbinding, time-out of een fout van een tussenliggende server). Een
// antwoord met een databasecode is wél een zekere uitkomst: dan is de transactie teruggedraaid.
function onbekend(fout) {
  if (!fout) return false;
  if (fout.onzeker) return true;
  if (fout.code) return false;
  const s = fout.status;
  return !s || s === 408 || s >= 500 || /fetch|network|socket|abort|timeout/i.test(fout.message || '');
}

// Verlopen of ongeldige sessie (JWT): het verzoek is zeker niet uitgevoerd.
function sessieFout(fout) {
  return !!fout && (fout.status === 401 || /^PGRST30\d$/.test(fout.code || ''));
}

// De server kent een kolom, tabel of functie niet die deze app vraagt: de database loopt achter op de app (een migratie
// ontbreekt nog). Uitrolvolgorde is eerst de migratie, dan de app; zo valt een verkeerde volgorde direct op, met een
// begrijpelijke melding in plaats van alleen "Geen verbinding". De sync blijft het opnieuw proberen.
// 42703 kolom, 42P01 tabel, 42883 functie (PostgreSQL); PGRST204 kolom, PGRST205 tabel, PGRST202 functie (PostgREST).
const SCHEMA_ACHTER = new Set(['42703', '42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205']);
export const schemaAchter = fout => !!fout && SCHEMA_ACHTER.has(fout.code || '');

// Vertaalt een fout naar een vaste melding. Nooit de ruwe tekst of details tonen of loggen.
export function meldingVoor(fout) {
  if (!fout) return null;
  const code = fout.code || '';
  if (schemaAchter(fout)) return { soort: 'bijwerken', tekst: MELDINGEN.bijwerken };
  // Eerst de databasecode: PostgREST geeft een unieke-sleutelfout (23505) ook als HTTP 409, maar dat is "staat er al",
  // geen versieconflict.
  if (code === '23505') return { soort: 'dubbel', tekst: MELDINGEN.dubbel };
  if (code === 'PT409' || fout.status === 409) return { soort: 'conflict', tekst: MELDINGEN.conflict };
  if (sessieFout(fout)) return { soort: 'sessie', tekst: MELDINGEN.sessie };
  if (code === 'P0002' || code === '42501' || fout.status === 403) return { soort: 'toegang', tekst: MELDINGEN.toegang };
  if (code === '23514' || code === '22023' || code === '22P02') return { soort: 'ongeldig', tekst: MELDINGEN.ongeldig };
  if (onbekend(fout)) return { soort: 'onzeker', tekst: MELDINGEN.onzeker };
  return { soort: 'fout', tekst: MELDINGEN.fout };
}

const foutVan = r => (r?.error ? { ...r.error, status: r.status } : null);
const leeg = () => ({ lid: null, leden: [], boodschappen: [], taken: [], afspraken: [], uitzonderingen: [],
  vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [], spullen: [], documenten: [], documentKoppelingen: [],
  plannen: [], planOnderdelen: [], evenementen: [], evenementLijsten: [], evenementItems: [], notities: [], notitieRegels: [], notitieKoppelingen: [], notitiePins: [] });
// Lijsten met toevoegingen als opdracht (zie OPDRACHTEN).
const OPDRACHT_LIJSTEN = ['boodschappen', 'taken', 'afspraken', 'vakanties', 'pakitems', 'paklijsten'];

// Een kalenderdag (jjjj-mm-dd) plus n dagen, zonder tijdzone-effecten.
function plusDagen(dag, n) {
  const d = new Date(`${dag}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/**
 * De laatste dag van een vakantie (docs/thuisplanner-vakanties.md §6.5): de einddatum; zonder einddatum geldt een
 * vakantie als hoogstens 14 dagen (vertrek + 13); zonder datum: null (nooit voorbij).
 */
export function laatsteDag(v) {
  if (!v?.start_date) return null;
  return v.end_date || plusDagen(v.start_date, 13);
}
/** Is de vakantie voorbij op deze dag (jjjj-mm-dd)? Een vakantie zonder datum is nooit voorbij. */
export function vakantieVoorbij(v, vandaag) {
  const l = laatsteDag(v);
  return l !== null && l < vandaag;
}
// UUID versie 4 uit de cryptografische toevalsgenerator van het platform. crypto.randomUUID() bestaat
// alleen in een "secure context" (HTTPS of localhost); op een telefoon via http://<lan-ip> ontbreekt hij.
// crypto.getRandomValues() is daar wel beschikbaar (Web Crypto, ook zonder secure context) en is even sterk.
// Geen Math.random: ontbreekt ook getRandomValues, dan liever een duidelijke fout dan zwakke id's.
export function uuidV4(c = globalThis.crypto) {
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  if (typeof c?.getRandomValues !== 'function') throw new Error('Geen cryptografische willekeur beschikbaar (crypto.getRandomValues)');
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;   // versie 4
  b[8] = (b[8] & 0x3f) | 0x80;   // variant RFC 4122
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const nieuweId = () => uuidV4();

// De kalenderdag op dit toestel (jjjj-mm-dd), niet in UTC: anders telt een taak die na middernacht maar vóór
// de UTC-dagwissel wordt afgevinkt (in Nederland 00:00–02:00) voor gisteren.
export function lokaleDatum(d = new Date()) {
  const twee = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}`;
}
const tekstSleutel = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const VERVALLEN = Symbol('vervallen');   // antwoord van een beëindigde generatie

// Vaste volgorde, lege waarden achteraan (zoals de server sorteerde). ISO-datums en -tijden laten zich
// als tekst vergelijken.
const volgorde = (...velden) => (a, b) => {
  for (const v of velden) {
    const x = a[v] ?? null, y = b[v] ?? null;
    if (x === y) continue;
    if (x === null) return 1;
    if (y === null) return -1;
    return x < y ? -1 : 1;
  }
  return 0;
};
const SORTEER = {
  boodschappen: volgorde('created_at', 'id'),
  taken: volgorde('created_at', 'id'),
  afspraken: volgorde('start_date', 'start_time', 'id'),
  leden: volgorde('sort', 'created_at', 'id'),
  vakanties: volgorde('start_date', 'created_at', 'id'),   // zonder datum achteraan
  pakitems: volgorde('created_at', 'id'),
  paklijsten: volgorde('created_at', 'id'),   // zoals aangemaakt (besluit 22 oktober 2026)
  vakantieKoppelingen: volgorde('created_at', 'id'),
  spullen: volgorde('name', 'id'),
  documenten: volgorde('created_at', 'id'),
  documentKoppelingen: volgorde('created_at', 'id'),
  plannen: volgorde('created_at', 'id'),
  planOnderdelen: volgorde('position', 'created_at', 'id'),
  evenementen: volgorde('occasion_date', 'created_at', 'id'),
  evenementLijsten: volgorde('position', 'created_at', 'id'),
  evenementItems: volgorde('created_at', 'id'),
  notities: volgorde('created_at', 'id'),
  notitieRegels: volgorde('position', 'created_at', 'id'),
  notitieKoppelingen: volgorde('created_at', 'id'),
};

// Opdrachten per account en huishouden in het geheugen van de pagina: ze overleven stop()/start() en een
// unmount van het onderdeel dat de sync gebruikt. (Tests geven een eigen geheugen mee om een herstart
// van de pagina na te bootsen.)
const PAGINAGEHEUGEN = new Map();
const VOORVOEGSEL = 'thuisplanner-opdracht:';

// Alle onbevestigde opdrachten van één account op dit toestel (alle huishoudens): in het paginageheugen en in de
// opslag. Voor de waarschuwing bij uitloggen (besluit P2). Alleen identiteiten, nooit inhoud.
function opdrachtenVanAccount({ opslag = null, geheugen = PAGINAGEHEUGEN, gebruiker }) {
  const ids = new Set();
  const sleutels = [];
  if (!gebruiker) return { ids, sleutels };
  for (const [k, m] of geheugen) if (k.startsWith(`${gebruiker}:`)) for (const id of m.keys()) ids.add(id);
  if (opslag) {
    try {
      const p = `${VOORVOEGSEL}${gebruiker}:`;
      for (let i = 0; i < opslag.length; i++) {
        const k = opslag.key(i);
        if (!k || !k.startsWith(p)) continue;
        sleutels.push(k);
        ids.add(k.slice(k.lastIndexOf(':') + 1));
      }
    } catch { /* opslag niet leesbaar */ }
  }
  return { ids, sleutels };
}

/** Hoeveel opdrachten van dit account op dit toestel nog niet door de server zijn bevestigd (alle huishoudens). */
export function onbevestigdOpToestel(o) {
  return opdrachtenVanAccount(o).ids.size;
}

/**
 * Alle onbevestigde opdrachten van dit account van dit toestel wissen (geheugen en opslag, alle huishoudens). Alleen
 * na een uitdrukkelijke keuze van de gebruiker bij uitloggen (besluit P2); nooit automatisch (P4). Wat de server al
 * heeft, blijft daar. Geeft het aantal gewiste opdrachten.
 */
export function wisOnbevestigdOpToestel({ opslag = null, geheugen = PAGINAGEHEUGEN, gebruiker }) {
  const { ids, sleutels } = opdrachtenVanAccount({ opslag, geheugen, gebruiker });
  if (!gebruiker) return 0;
  // In het geheugen leegmaken in plaats van vervangen: een sync die nog loopt, houdt dezelfde Map vast.
  for (const [k, m] of geheugen) if (k.startsWith(`${gebruiker}:`)) m.clear();
  for (const k of sleutels) { try { opslag.removeItem(k); } catch { /* niets */ } }
  return ids.size;
}
const zonderLeeg = obj => Object.keys(obj || {}).filter(k => obj[k] != null && k !== 'id').sort().map(k => [k, obj[k]]);
// Inhoud van een opdracht, om een mogelijk dubbele nieuwe toevoeging te herkennen (nooit om te hergebruiken).
const inhoudSleutel = o => JSON.stringify(o.soort === 'boodschap' ? [o.soort, tekstSleutel(o.naam)]
  : o.soort === 'taak' ? [o.soort, tekstSleutel(o.titel), zonderLeeg(o.velden)]
    : o.soort === 'vakantie' ? [o.soort, tekstSleutel(o.vakantie?.name), o.vakantie?.start_date ?? null, o.vakantie?.end_date ?? null]
      : o.soort === 'pakitem' ? [o.soort, o.pakitem?.trip_id, o.pakitem?.member_id ?? null, o.pakitem?.list_id ?? null, tekstSleutel(o.pakitem?.name)]
        : o.soort === 'paklijst' ? [o.soort, o.paklijst?.trip_id, tekstSleutel(o.paklijst?.name)]
          : [o.soort, zonderLeeg(o.afspraak)]);
const prive = o => o.soort === 'afspraak' && o.afspraak?.visibility === 'private';

// Toevoegingen als opdracht: soort -> lijst in de toestand, tabel voor de controle "bestaat dit id al".
const OPDRACHTEN = {
  boodschap: { lijst: 'boodschappen', tabel: 'shopping_items' },
  taak: { lijst: 'taken', tabel: 'tasks' },
  afspraak: { lijst: 'afspraken', tabel: 'events' },
  vakantie: { lijst: 'vakanties', tabel: 'trips' },
  pakitem: { lijst: 'pakitems', tabel: 'trip_packing_items' },
  paklijst: { lijst: 'paklijsten', tabel: 'trip_packing_lists' },
};

/**
 * @param {object} o
 * @param {import('@supabase/supabase-js').SupabaseClient} o.supabase  client met de sessie van de gebruiker (nooit service-role)
 * @param {string} o.huishoudenId
 * @param {(toestand: object) => void} [o.opWijziging]  wordt na elke verandering aangeroepen
 * @param {number} [o.vangnetMs]  periodiek volledig ophalen (standaard 30 s)
 * @param {number} [o.paginaGrootte]  rijen per pagina bij ophalen (standaard 1000)
 * @param {Storage} [o.opslag]  duurzame opslag (in de browser localStorage): onbevestigde toevoegingen
 *   overleven herladen, sluiten en opnieuw inloggen, met dezelfde UUID. Eén sleutel per opdracht, met
 *   account en huishouden. Weigert de browser opslag, dan meldt toestand.opslagDuurzaam = false.
 * @param {boolean} [o.bewaarInhoud]  ook de inhoud duurzaam bewaren (standaard niet, besluit P1). Alleen voor de
 *   ontwikkelmodus met fictieve gegevens (P3). Privé-afspraken nooit, ook dan niet.
 * @param {Map} [o.geheugen]  geheugen van de pagina (standaard gedeeld binnen de pagina)
 * @param {(soort: string, status: string) => void} [o.spoor]  optioneel: kanaalstatus volgen (geen inhoud)
 * @param {boolean} [o.spullen]  ook Mijn spullen & Documenten ophalen (migratie 29). Standaard uit: dan zijn de
 *   zoekopdrachten precies die van vóór deze functie, ook op een database zonder de spullentabellen.
 * @param {boolean} [o.plannen]  ook Plannen ophalen (besluit 18, migratie 20261111120000): plannen, onderdelen en de
 *   planvelden van taken. Standaard uit: dan precies de zoekopdrachten van daarvoor, ook zonder die migratie.
 * @param {boolean} [o.evenementen]  ook Evenementen ophalen (migratie 20261211120000): evenementen, hun lijsten en items.
 *   Standaard uit: dan precies de zoekopdrachten van daarvoor, ook zonder die migratie.
 * @param {boolean} [o.notities]  ook Notities ophalen (besluit 22, migratie 20261213120000). Standaard uit.
 */
export function maakSync({ supabase, huishoudenId, opWijziging = () => {}, vangnetMs = 30000, debounceMs = 150,
  paginaGrootte = 1000, opslag = null, bewaarInhoud = false, geheugen = PAGINAGEHEUGEN, spoor = () => {},
  vandaag = () => lokaleDatum(), spullen = false, plannen = false, evenementen = false, notities = false }) {
  let toestand = { status: STATUS.LADEN, melding: null, laatstOpgehaald: null, opslagDuurzaam: null, ...leeg() };
  let generatie = 0;         // elke start() en elke beëindiging begint een nieuwe generatie
  let levend = false;        // tussen start() en stop()/verlies van toegang
  let kanaal = null;
  let kanaalNaam = null;     // van de server: household:<id>:<epoch>
  let bezig = null;          // lopende ophaalronde (promise)
  let nogmaals = false;      // tijdens een ronde kwam er een nieuw seintje binnen
  let debounce = null;
  let vangnet = null;
  let herverbinden = null;
  let pogingen = 0;
  let gebruiker = null;      // account-ID van de sessie bij start(): sleutel voor geheugen en opslag
  let duurzaam = false;      // werkt de opslag?
  const bekend = new Map();  // `${t}:${id}` -> versie die we al hebben (dubbele seintjes negeren)
  let openstaand = new Map();     // id -> opdracht die (nog) niet bevestigd is (gedeeld via het paginageheugen)
  const geopend = new Map();      // afgelopen vakanties die de app nu toont (met een teller): hun paklijst gaat mee in elke ronde
  const verwerkt = { seintjes: 0, genegeerd: 0, rondes: 0 };

  // Hoort een antwoord nog bij de huidige generatie? Zo niet, dan negeren: niets in de cache, niets melden.
  const geldig = g => levend && g === generatie;

  // ---- eigen wijzigingen boven op een ophaalronde ------------------------------------------------
  // Een ophaalronde die begon vóórdat de server een eigen wijziging had (een seintje, het vangnet, een eerdere eigen
  // wijziging of een wijziging van een ander lid), kan pas ná die wijziging binnenkomen. Zonder meer zou de oude serverrij
  // dan de optimistische stand vervangen: een net afgevinkte boodschap staat even weer op de lijst en verdwijnt pas bij de
  // volgende ronde (werkpakket A, 13 december 2026). Daarom blijft elke optimistische wijziging een laag die over elke
  // binnenkomende ronde wordt gelegd, tot een ronde landt die pas begon nadat de server antwoordde.
  //   tot: Infinity zolang de wijziging onderweg is; daarna de klokstand van het antwoord. Een ronde met een latere
  //   startstand heeft de wijziging gezien (of wat iemand daarna deed): dan valt de laag weg en geldt de server.
  let klok = 0;
  const lagen = new Set();   // { f: optimistisch, g: generatie, tot }
  function metLagen(delta, start) {
    for (const l of lagen) if (l.g !== generatie || l.tot < start) lagen.delete(l);
    let uit = delta;
    for (const l of lagen) uit = { ...uit, ...l.f({ ...toestand, ...uit }) };
    return uit;
  }
  const zet = (delta) => {
    if (!levend) return;
    toestand = { ...toestand, ...delta };
    opWijziging(toestand);
  };

  // ---- opdrachten (toevoegingen): geheugen en opslag ------------------------------------------
  // Staat van een opdracht:
  //   verzenden  onderweg (wordt na een herstart: onzeker, want het antwoord kan verloren zijn);
  //   onzeker    uitkomst onbekend, misschien al op de server. Blijft tot aantoonbaar bevestigd (de
  //              server geeft het id terug, of een poging slaagt of meldt "al verwerkt") of tot de
  //              gebruiker hem uitdrukkelijk vergeet. Een latere fout, ook een verlopen sessie, verandert
  //              dat niet;
  //   geweigerd  de eerste poging is zeker niet uitgevoerd (verlopen sessie): bewaard, met dezelfde UUID.
  // Opgeruimd wordt alleen na bevestiging, na een zekere weigering van een eerste poging (ongeldig, geen
  // lid) of via vergeten. Naar de opslag gaat alleen de identiteit (P1); de inhoud blijft in het paginageheugen.
  // Alleen met bewaarInhoud (ontwikkelmodus) ook de inhoud, behalve van privé-afspraken.
  const prefix = () => `${VOORVOEGSEL}${gebruiker}:${huishoudenId}:`;
  function opslagProef() {
    if (!opslag || !gebruiker) return false;
    try {
      const k = `${VOORVOEGSEL}proef`;
      opslag.setItem(k, '1');
      const ok = opslag.getItem(k) === '1';
      opslag.removeItem(k);
      return ok;
    } catch { return false; }
  }
  function bewaar(o) {
    if (!duurzaam) return false;
    // Zonder inhoud: van een afspraak alleen of hij privé is (dat bepaalt hoe hij opnieuw wordt ingevoerd).
    const inhoud = prive(o) || !bewaarInhoud || o.inhoudNietBewaard
      ? { inhoudNietBewaard: true, ...(o.soort === 'afspraak' ? { afspraak: { visibility: prive(o) ? 'private' : 'household' } } : {}) }
      : { naam: o.naam, titel: o.titel, velden: o.velden, afspraak: o.afspraak, tripId: o.tripId, later: o.later, vakantie: o.vakantie, pakitem: o.pakitem, paklijst: o.paklijst };
    try {
      opslag.setItem(prefix() + o.id, JSON.stringify({ v: 1, soort: o.soort, id: o.id, gebruiker, huishouden: huishoudenId,
        staat: o.staat, ooitOnzeker: !!o.ooitOnzeker, ...inhoud }));
      return true;
    } catch {
      duurzaam = false;
      zet({ opslagDuurzaam: false });
      return false;
    }
  }
  function vergeet(id) {
    openstaand.delete(id);
    if (opslag && gebruiker) { try { opslag.removeItem(prefix() + id); } catch { /* niets */ } }
  }
  function leesOpslag() {
    const uit = new Map();
    if (!opslag || !gebruiker) return uit;
    try {
      const p = prefix();
      for (let i = 0; i < opslag.length; i++) {
        const k = opslag.key(i);
        if (!k || !k.startsWith(p)) continue;
        let o;
        try { o = JSON.parse(opslag.getItem(k)); } catch { continue; }
        // Alleen van dit account en dit huishouden (sleutel én inhoud).
        if (o && o.v === 1 && OPDRACHTEN[o.soort] && o.id === k.slice(p.length) && o.gebruiker === gebruiker && o.huishouden === huishoudenId) uit.set(o.id, o);
      }
    } catch { /* opslag niet leesbaar */ }
    return uit;
  }
  // Opslag en geheugen gelijktrekken: opdrachten uit een vorige sessie of een ander tabblad erbij; wat een
  // ander tabblad bevestigde of vergat, eruit (niet wat hier nog onderweg is).
  function metOpslag() {
    const opgeslagen = leesOpslag();
    for (const [id, o] of opgeslagen) {
      if (openstaand.has(id)) continue;
      const staat = o.staat === 'geweigerd' && !o.ooitOnzeker ? 'geweigerd' : 'onzeker';
      openstaand.set(id, { ...o, staat, ooitOnzeker: staat === 'onzeker', bewaard: true });
    }
    if (duurzaam) for (const [id, o] of openstaand) if (o.bewaard && o.staat !== 'verzenden' && !opgeslagen.has(id)) openstaand.delete(id);
  }

  // Een nog niet bevestigde toevoeging zoals ze in de lijst staat.
  function voorlopig(o) {
    const basis = { id: o.id, version: 0, wachtend: o.staat === 'verzenden', onzeker: o.staat === 'onzeker', geweigerd: o.staat === 'geweigerd' };
    // Inhoud niet op dit toestel (na een herstart, P1): alleen de identiteit, zonder titel of naam.
    if (o.inhoudNietBewaard && o.soort === 'boodschap') return { ...basis, inhoudNietBewaard: true, name: null, checked_at: null, deferred: false };
    if (o.inhoudNietBewaard && o.soort === 'taak') return { ...basis, inhoudNietBewaard: true, title: null, due_date: null, done_on: null };
    if (o.inhoudNietBewaard && o.soort === 'vakantie') return { ...basis, inhoudNietBewaard: true, name: null, start_date: null, end_date: null, destination: null, notes: null };
    if (o.inhoudNietBewaard && o.soort === 'pakitem') return { ...basis, inhoudNietBewaard: true, trip_id: null, member_id: null, list_id: null, name: null, packed_at: null };
    if (o.inhoudNietBewaard && o.soort === 'paklijst') return { ...basis, inhoudNietBewaard: true, trip_id: null, name: null };
    if (o.soort === 'boodschap') return { ...basis, name: String(o.naam).trim(), checked_at: null, deferred: !!o.later };
    if (o.soort === 'taak') return { ...basis, title: o.titel, done_on: null, ...o.velden };
    if (o.soort === 'vakantie') {
      const v = o.vakantie || {};
      return { ...basis, name: v.name, start_date: v.start_date ?? null, end_date: v.end_date ?? null, destination: v.destination ?? null, notes: v.notes ?? null,
        ...(v.task_visibility != null ? { task_visibility: v.task_visibility } : {}) };
    }
    if (o.soort === 'pakitem') {
      const p = o.pakitem || {};
      return { ...basis, trip_id: p.trip_id, member_id: p.member_id ?? null, list_id: p.list_id ?? null, name: p.name, packed_at: null, packed_by_member_id: null };
    }
    if (o.soort === 'paklijst') {
      const l = o.paklijst || {};
      return { ...basis, trip_id: l.trip_id, name: l.name };
    }
    const a = o.afspraak || {};
    if (o.inhoudNietBewaard) return { ...basis, inhoudNietBewaard: true, visibility: a.visibility === 'household' ? 'household' : 'private', start_date: null, title: null, is_busy: false, participant_ids: [] };
    return { ...basis, start_date: a.start_date, start_time: a.start_time ?? null, end_date: a.end_date ?? null,
      end_time: a.end_time ?? null, visibility: a.visibility || 'household', title: a.title, location: a.location ?? null,
      notes: a.notes ?? null, preparation: a.preparation ?? null, participant_ids: a.participant_ids ?? [], is_busy: false };
  }
  // Serverrijen plus de toevoegingen die de server (nog) niet teruggaf. Zit een id er wel bij, dan is die
  // toevoeging aantoonbaar bevestigd.
  // bevestigd: id's die de server aantoonbaar heeft maar die niet in de lijsten staan (een pakitem van een vakantie
  // waarvan de paklijst niet wordt opgehaald, of een intussen verwijderd item).
  function samenvoegen(lijsten, bevestigd = new Set()) {
    metOpslag();
    for (const [id, o] of openstaand) {
      if (bevestigd.has(id) || lijsten[OPDRACHTEN[o.soort].lijst].some(x => x.id === id)) vergeet(id);
    }
    const uit = { ...lijsten };
    for (const o of openstaand.values()) {
      const l = OPDRACHTEN[o.soort].lijst;
      uit[l] = [...uit[l].filter(x => x.id !== o.id), voorlopig(o)];
    }
    for (const l of OPDRACHT_LIJSTEN) uit[l] = [...uit[l]].sort(SORTEER[l]);
    return uit;
  }
  const zonderVoorlopig = (lijst, id) => lijst.filter(x => !(x.id === id && (x.wachtend || x.onzeker || x.geweigerd || x.inhoudNietBewaard)));

  // ---- ophalen ----------------------------------------------------------------------------------
  // Alle pagina's van één bron, op id (keyset): een rij die tijdens het ophalen bestaat en niet wijzigt,
  // komt precies één keer mee, ook als er intussen rijen bijkomen of verdwijnen. Stoppen pas bij een
  // lege pagina, zodat een kleinere servergrens (max_rows) nooit stilletjes rijen afkapt.
  async function allePaginas(maak, g) {
    const rijen = [];
    let na = null;
    for (;;) {
      let q = maak();
      if (na !== null) q = q.gt('id', na);
      const r = await q.order('id').limit(paginaGrootte);
      if (r.error) throw foutVan(r);
      if (!geldig(g)) throw VERVALLEN;
      if (!r.data.length) return rijen;
      rijen.push(...r.data);
      na = r.data[r.data.length - 1].id;
    }
  }

  // Uitzonderingen op herhalende afspraken (verwijderde of losgemaakte voorkomens). Geen id-kolom: keyset
  // op de primaire sleutel (series_id, occurrence_date), met dezelfde garanties als allePaginas.
  async function alleUitzonderingen(g) {
    const rijen = [];
    let na = null;
    for (;;) {
      let q = supabase.from('event_exceptions').select('series_id,occurrence_date').eq('household_id', huishoudenId);
      if (na) q = q.or(`series_id.gt.${na.series_id},and(series_id.eq.${na.series_id},occurrence_date.gt.${na.occurrence_date})`);
      const r = await q.order('series_id').order('occurrence_date').limit(paginaGrootte);
      if (r.error) throw foutVan(r);
      if (!geldig(g)) throw VERVALLEN;
      if (r.data.length === 0) return rijen;   // pas klaar bij een lege pagina (de server kan minder teruggeven)
      rijen.push(...r.data);
      na = r.data[r.data.length - 1];
    }
  }

  async function haalOp(g) {
    // 1. Lidmaatschap: nog actief lid van dit huishouden?
    const lid = await supabase.rpc('my_memberships');
    if (lid.error) throw foutVan(lid);
    if (!geldig(g)) throw VERVALLEN;
    const mijn = (lid.data || []).find(m => m.household_id === huishoudenId);
    if (!mijn) return { geenToegang: true };
    // 2. Kanaalnaam en inhoud, alleen dit huishouden, alleen expliciete kolommen, alleen wat RLS
    //    teruggeeft. Pas als alles binnen is, gaat het naar de cache (geen halve vervanging).
    const [kn, b, t, a, l, u, v] = await Promise.all([
      supabase.rpc('household_channel', { p_household: huishoudenId }),
      allePaginas(() => supabase.from('shopping_items').select(VELDEN_BOODSCHAP).eq('household_id', huishoudenId).is('deleted_at', null), g),
      allePaginas(() => supabase.from('tasks').select(VELDEN_TAAK + (spullen ? ',possession_id' : '') + (plannen ? VELDEN_TAAK_PLAN : '')).eq('household_id', huishoudenId).is('deleted_at', null), g),
      allePaginas(() => supabase.from('event_overview').select(VELDEN_AFSPRAAK).eq('household_id', huishoudenId).is('deleted_at', null), g),
      allePaginas(() => supabase.from('household_members').select(VELDEN_LID).eq('household_id', huishoudenId), g),
      alleUitzonderingen(g),
      allePaginas(() => supabase.from('trips').select(VELDEN_VAKANTIE).eq('household_id', huishoudenId).is('deleted_at', null), g),
    ]);
    if (kn.error) {
      if (kn.error.code === '42501') return { geenToegang: true };
      throw foutVan(kn);
    }
    if (!geldig(g)) throw VERVALLEN;
    // 3. Paklijsten en koppelingen alleen van vakanties die niet voorbij zijn, plus de afgelopen vakanties die de app
    //    nu toont (vakantieOpenen). Zo groeit een ophaalronde niet mee met jaren aan oude paklijsten.
    const dag = vandaag();
    const actief = v.filter(x => geopend.has(x.id) || !vakantieVoorbij(x, dag)).map(x => x.id);
    // Onbevestigde vakanties en pakitems: bestaan ze al op de server (ook verwijderd, of bij een vakantie waarvan de
    // paklijst niet wordt opgehaald)? Dan zijn ze bevestigd.
    const teControleren = soort => [...openstaand.values()].filter(o => o.soort === soort).map(o => o.id);
    const [p, k, cv, cp, pl, cl] = await Promise.all([
      actief.length ? allePaginas(() => supabase.from('trip_packing_items').select(VELDEN_PAKITEM).eq('household_id', huishoudenId).in('trip_id', actief).is('deleted_at', null), g) : [],
      actief.length ? allePaginas(() => supabase.from('trip_shopping_links').select(VELDEN_KOPPELING).eq('household_id', huishoudenId).in('trip_id', actief).is('deleted_at', null), g) : [],
      teControleren('vakantie').length ? allePaginas(() => supabase.from('trips').select('id').eq('household_id', huishoudenId).in('id', teControleren('vakantie')), g) : [],
      teControleren('pakitem').length ? allePaginas(() => supabase.from('trip_packing_items').select('id').eq('household_id', huishoudenId).in('id', teControleren('pakitem')), g) : [],
      actief.length ? allePaginas(() => supabase.from('trip_packing_lists').select(VELDEN_PAKLIJST).eq('household_id', huishoudenId).in('trip_id', actief).is('deleted_at', null), g) : [],
      teControleren('paklijst').length ? allePaginas(() => supabase.from('trip_packing_lists').select('id').eq('household_id', huishoudenId).in('id', teControleren('paklijst')), g) : [],
    ]);
    if (!geldig(g)) throw VERVALLEN;
    // 4. Mijn spullen & Documenten (alleen met de optie): niet verwijderd, of nog in de prullenbak (30 dagen).
    let sp = [], dc = [], dk = [];
    if (spullen) {
      const grens = new Date(Date.now() - PRULLENBAK_MS).toISOString();
      [sp, dc, dk] = await Promise.all([
        allePaginas(() => supabase.from('possessions').select(VELDEN_SPUL).eq('household_id', huishoudenId).or(`deleted_at.is.null,deleted_at.gt.${grens}`), g),
        allePaginas(() => supabase.from('documents').select(VELDEN_DOCUMENT).eq('household_id', huishoudenId).or(`deleted_at.is.null,deleted_at.gt.${grens}`), g),
        allePaginas(() => supabase.from('document_links').select(VELDEN_DOCKOPPELING).eq('household_id', huishoudenId).is('deleted_at', null), g),
      ]);
      if (!geldig(g)) throw VERVALLEN;
    }
    // 5. Plannen (alleen met de optie): niet verwijderde plannen en onderdelen.
    let pn = [], po = [];
    if (plannen) {
      [pn, po] = await Promise.all([
        allePaginas(() => supabase.from('plans').select(VELDEN_PLAN).eq('household_id', huishoudenId).is('deleted_at', null), g),
        allePaginas(() => supabase.from('plan_sections').select(VELDEN_ONDERDEEL).eq('household_id', huishoudenId).is('deleted_at', null), g),
      ]);
      if (!geldig(g)) throw VERVALLEN;
    }
    // 6. Evenementen (alleen met de optie): niet verwijderde evenementen; hun niet verwijderde lijsten en items.
    let ev = [], el = [], ei = [];
    if (evenementen) {
      ev = await allePaginas(() => supabase.from('occasions').select(VELDEN_EVENEMENT).eq('household_id', huishoudenId).is('deleted_at', null), g);
      const ids = ev.map(x => x.id);
      if (ids.length) {
        [el, ei] = await Promise.all([
          allePaginas(() => supabase.from('occasion_lists').select(VELDEN_EVLIJST).eq('household_id', huishoudenId).in('occasion_id', ids).is('deleted_at', null), g),
          allePaginas(() => supabase.from('occasion_items').select(VELDEN_EVITEM).eq('household_id', huishoudenId).in('occasion_id', ids).is('deleted_at', null), g),
        ]);
      }
      if (!geldig(g)) throw VERVALLEN;
      // Items van een verwijderde lijst horen er niet meer bij.
      const lijstIds = new Set(el.map(x => x.id));
      ei = ei.filter(x => lijstIds.has(x.list_id));
    }
    // 6. Notities (alleen met de optie): niet verwijderd of nog terug te zetten (30 dagen), met regels, koppelingen en de
    //    eigen pins (RLS geeft die van anderen niet).
    let nt = [], nr = [], nk = [], np = [];
    if (notities) {
      const grens = new Date(Date.now() - PRULLENBAK_MS).toISOString();
      [nt, nr, nk, np] = await Promise.all([
        allePaginas(() => supabase.from('notes').select(VELDEN_NOTITIE).eq('household_id', huishoudenId).or(`deleted_at.is.null,deleted_at.gt.${grens}`), g),
        allePaginas(() => supabase.from('note_items').select(VELDEN_REGEL).eq('household_id', huishoudenId).is('deleted_at', null), g),
        allePaginas(() => supabase.from('note_links').select(VELDEN_NOTITIEKOPPELING).eq('household_id', huishoudenId).is('deleted_at', null), g),
        allePaginas(() => supabase.from('note_pins').select(VELDEN_PIN).eq('household_id', huishoudenId), g),
      ]);
      if (!geldig(g)) throw VERVALLEN;
    }
    return { evenementen: ev.sort(SORTEER.evenementen), evenementLijsten: el.sort(SORTEER.evenementLijsten), evenementItems: ei.sort(SORTEER.evenementItems),
      notities: nt.sort(SORTEER.notities), notitieRegels: nr.sort(SORTEER.notitieRegels), notitieKoppelingen: nk.sort(SORTEER.notitieKoppelingen), notitiePins: np,
      plannen: pn.sort(SORTEER.plannen), planOnderdelen: po.sort(SORTEER.planOnderdelen), spullen: sp.sort(SORTEER.spullen), documenten: dc.sort(SORTEER.documenten), documentKoppelingen: dk.sort(SORTEER.documentKoppelingen),
      lid: mijn, kanaalNaam: kn.data, boodschappen: b, taken: t, afspraken: a, leden: l.sort(SORTEER.leden), uitzonderingen: u,
      vakanties: v, pakitems: p, paklijsten: pl, vakantieKoppelingen: k.sort(SORTEER.vakantieKoppelingen), bevestigd: new Set([...cv, ...cp, ...cl].map(x => x.id)) };
  }

  // Eén ophaalronde tegelijk; seintjes tijdens een ronde leiden tot precies één extra ronde.
  function vernieuw() {
    if (!levend) return Promise.resolve();
    if (bezig) { nogmaals = true; return bezig; }
    const g = generatie;
    const p = (async () => {
      do {
        nogmaals = false;
        verwerkt.rondes++;
        const start = ++klok;   // wat de server vóór dit moment bevestigde, zit in deze ronde (zie lagen)
        if (toestand.status !== STATUS.OFFLINE) zet({ status: toestand.lid ? STATUS.SYNCHRONISEREN : STATUS.LADEN });
        let r;
        try {
          r = await haalOp(g);
        } catch (e) {
          if (!geldig(g)) return;
          zet(sessieFout(e) ? { status: STATUS.OFFLINE, melding: { soort: 'sessie', tekst: MELDINGEN.sessieBewaard } }
            : schemaAchter(e) ? { status: STATUS.OFFLINE, melding: { soort: 'bijwerken', tekst: MELDINGEN.bijwerken } }
              : { status: STATUS.OFFLINE });
          planHerverbinden();
          return;
        }
        if (!geldig(g)) return;
        if (r.geenToegang) { beeindig(STATUS.GEEN_TOEGANG, { soort: 'toegang', tekst: MELDINGEN.toegang }); return; }
        bekend.clear();
        for (const x of r.boodschappen) bekend.set(`shopping_items:${x.id}`, x.version);
        for (const x of r.taken) bekend.set(`tasks:${x.id}`, x.version);
        for (const x of r.afspraken) bekend.set(`events:${x.id}`, x.version);
        for (const x of r.vakanties) bekend.set(`trips:${x.id}`, x.version);
        for (const x of r.pakitems) bekend.set(`trip_packing_items:${x.id}`, x.version);
        for (const x of r.paklijsten) bekend.set(`trip_packing_lists:${x.id}`, x.version);
        for (const x of r.vakantieKoppelingen) bekend.set(`trip_shopping_links:${x.id}`, x.version);
        for (const x of r.spullen) bekend.set(`possessions:${x.id}`, x.version);
        for (const x of r.documenten) bekend.set(`documents:${x.id}`, x.version);
        for (const x of r.documentKoppelingen) bekend.set(`document_links:${x.id}`, x.version);
        for (const x of r.plannen) bekend.set(`plans:${x.id}`, x.version);
        for (const x of r.planOnderdelen) bekend.set(`plan_sections:${x.id}`, x.version);
        for (const x of r.evenementen) bekend.set(`occasions:${x.id}`, x.version);
        for (const x of r.evenementLijsten) bekend.set(`occasion_lists:${x.id}`, x.version);
        for (const x of r.evenementItems) bekend.set(`occasion_items:${x.id}`, x.version);
        for (const x of r.notities) bekend.set(`notes:${x.id}`, x.version);
        for (const x of r.notitieRegels) bekend.set(`note_items:${x.id}`, x.version);
        for (const x of r.notitieKoppelingen) bekend.set(`note_links:${x.id}`, x.version);
        const lijsten = samenvoegen({ boodschappen: r.boodschappen, taken: r.taken, afspraken: r.afspraken,
          vakanties: r.vakanties, pakitems: r.pakitems, paklijsten: r.paklijsten }, r.bevestigd);
        // Verbonden = gegevens actueel én het kanaal luistert. Kanaal nog niet open: bij de eerste ronde
        // nog "laden", daarna "offline" (er komen dan geen seintjes binnen).
        // Eigen wijzigingen die deze ronde mogelijk nog niet zag, gaan er weer overheen (zie lagen).
        zet({ ...metLagen({ lid: r.lid, leden: r.leden, uitzonderingen: r.uitzonderingen, vakantieKoppelingen: r.vakantieKoppelingen, ...lijsten,
              ...(spullen ? { spullen: r.spullen, documenten: r.documenten, documentKoppelingen: r.documentKoppelingen } : {}),
              ...(plannen ? { plannen: r.plannen, planOnderdelen: r.planOnderdelen } : {}),
              ...(evenementen ? { evenementen: r.evenementen, evenementLijsten: r.evenementLijsten, evenementItems: r.evenementItems } : {}),
              ...(notities ? { notities: r.notities, notitieRegels: r.notitieRegels, notitieKoppelingen: r.notitieKoppelingen, notitiePins: r.notitiePins } : {}) }, start),
              status: kanaalOpen() ? STATUS.VERBONDEN : (kanaal ? STATUS.OFFLINE : STATUS.LADEN),
              // De database is bij (de migratie staat er nu): de melding "wordt bijgewerkt" verdwijnt vanzelf.
              ...(toestand.melding?.soort === 'bijwerken' ? { melding: null } : {}),
              laatstOpgehaald: new Date().toISOString() });
        // Andere kanaalnaam (iemand verloor toegang): overstappen. Het oude kanaal krijgt niets meer.
        if (r.kanaalNaam !== kanaalNaam) {
          const wasVerbonden = kanaal !== null;
          kanaalNaam = r.kanaalNaam;
          if (wasVerbonden) verbind();
        }
      } while (nogmaals && geldig(g));
    })();
    bezig = p;
    p.finally(() => { if (bezig === p) bezig = null; });
    return p;
  }

  // Seintje: alleen {t, id, v, op}. Al bekend (zelfde of nieuwere versie)? Dan niets doen.
  function opSeintje(bericht) {
    if (!levend) return;
    const p = bericht?.payload || {};
    verwerkt.seintjes++;
    if (p.v != null && MET_VERSIE.has(p.t)) {
      const al = bekend.get(`${p.t}:${p.id}`);
      if (al != null && al >= p.v) { verwerkt.genegeerd++; return; }
    }
    clearTimeout(debounce);
    debounce = setTimeout(vernieuw, debounceMs);
  }

  const kanaalOpen = () => kanaal?.state === 'joined';

  // Kanaal netjes afmelden. realtime-js geeft bij channel() een bestaand kanaal met dezelfde naam terug;
  // daarom moet het oude echt weg zijn vóór een nieuw kanaal. Zonder verbinding kan afmelden niet: dan
  // lokaal opruimen.
  async function stopKanaal() {
    if (!kanaal) return;
    const k = kanaal;
    kanaal = null;
    if (supabase.realtime.isConnected()) {
      try { await supabase.removeChannel(k); } catch { /* lokaal opruimen hieronder */ }
    }
    if (supabase.getChannels().includes(k)) {
      k.teardown?.();
      supabase.realtime.channels = supabase.realtime.channels.filter(c => c !== k);
    }
  }

  function planHerverbinden() {
    if (!levend || herverbinden) return;
    const g = generatie;
    const wacht = Math.min(30000, 1000 * 2 ** Math.min(pogingen++, 5));
    herverbinden = setTimeout(() => { herverbinden = null; if (geldig(g)) verbind(); }, wacht);
  }

  async function verbind() {
    if (!levend) return;
    const g = generatie;
    if (!kanaalNaam) {
      // Nog geen kanaalnaam (eerste ronde mislukt): eerst ophalen; dat plant zelf opnieuw bij een fout.
      await vernieuw();
      if (!geldig(g) || !kanaalNaam || kanaal) return;
    }
    await stopKanaal();
    if (!geldig(g)) return;
    await supabase.realtime.setAuth();   // het actuele toegangstoken voor private kanalen
    if (!geldig(g)) return;
    // Na een verbroken (of handmatig gesloten) socket verbindt realtime-js niet altijd zelf opnieuw, en
    // connect() doet niets zolang er nog een mislukte verbinding bestaat: dan eerst opruimen.
    if (!supabase.realtime.isConnected()) {
      supabase.realtime.disconnect();
      supabase.realtime.connect();
    }
    const k = supabase.channel(kanaalNaam, { config: { private: true } })
      .on('broadcast', { event: 'wijziging' }, opSeintje);
    kanaal = k;
    k.subscribe((status) => {
      if (!geldig(g) || kanaal !== k) return;
      spoor('kanaal', status);   // alleen de status, nooit inhoud
      if (status === 'SUBSCRIBED') {
        pogingen = 0;
        vernieuw();   // na (her)verbinden altijd volledig ophalen: niets gemist
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        // Geweigerd of verbroken. Ophalen beslist of het toegang is (geen-toegang), een nieuwe
        // kanaalnaam (overstappen) of netwerk (offline).
        zet({ status: STATUS.OFFLINE });
        vernieuw();
        planHerverbinden();
      }
    });
  }

  const opOnline = () => { if (!levend) return; pogingen = 0; verbind(); };
  const opOffline = () => zet({ status: STATUS.OFFLINE });

  // Einde van deze generatie (stoppen of geen toegang): timers en luisteraars weg, alle gegevens uit de
  // cache, één laatste melding zonder inhoud. Wat daarna nog binnenkomt, hoort bij een oude generatie en
  // wordt genegeerd. Onbevestigde opdrachten blijven in het paginageheugen en de opslag (alleen hun
  // aantal staat in de toestand); ze verdwijnen alleen na bevestiging of via vergeten.
  function beeindig(status, melding = null) {
    generatie++;
    levend = false;
    clearTimeout(debounce); clearTimeout(herverbinden); clearInterval(vangnet);
    debounce = herverbinden = vangnet = null;
    globalThis.removeEventListener?.('online', opOnline);
    globalThis.removeEventListener?.('offline', opOffline);
    bezig = null; nogmaals = false; kanaalNaam = null;
    bekend.clear();
    lagen.clear();
    geopend.clear();
    metOpslag();
    toestand = { status, melding, laatstOpgehaald: null, opslagDuurzaam: toestand.opslagDuurzaam, bewaardOpToestel: openstaand.size, ...leeg() };
    opWijziging(toestand);
    return stopKanaal();
  }

  async function start() {
    if (levend) return;
    generatie++;
    const g = generatie;
    levend = true;
    pogingen = 0;
    toestand = { status: STATUS.LADEN, melding: null, laatstOpgehaald: null, opslagDuurzaam: null, ...leeg() };
    opWijziging(toestand);
    globalThis.addEventListener?.('online', opOnline);
    globalThis.addEventListener?.('offline', opOffline);
    vangnet = setInterval(() => { if (geldig(g)) vernieuw(); }, vangnetMs);
    // Account van deze sessie: sleutel voor geheugen en opslag (nooit opdrachten van een ander account).
    const s = await supabase.auth.getSession();
    if (!geldig(g)) return;
    gebruiker = s.data?.session?.user?.id || null;
    const sleutel = `${gebruiker}:${huishoudenId}`;
    if (!geheugen.has(sleutel)) geheugen.set(sleutel, new Map());
    openstaand = gebruiker ? geheugen.get(sleutel) : new Map();
    duurzaam = opslagProef();
    zet({ opslagDuurzaam: duurzaam });
    metOpslag();
    await vernieuw();
    if (geldig(g) && !kanaal) await verbind();
  }

  // Stoppen (uitloggen, ander huishouden kiezen, unmount): kanaal weg, alle gegevens uit de cache.
  // Onbevestigde opdrachten blijven bewaard (zie beeindig).
  function stop() {
    return beeindig(STATUS.GESTOPT);
  }

  // ---- schrijven ---------------------------------------------------------------------------
  const geenVerbinding = () => globalThis.navigator?.onLine === false;

  // Wijzigen (met versie). Bij een fout wordt alleen de eigen optimistische wijziging teruggedraaid,
  // op de huidige stand (nooit een oude momentopname terugzetten). Onbekende uitkomst: geen tweede
  // poging; de volgende ophaalronde laat zien wat er echt staat.
  // nietGevonden: een eigen melding voor P0002 (iets wat intussen verwijderd is), waar dat geen privacyreden heeft.
  async function schrijf(uitvoeren, { optimistisch, terugdraaien, nietGevonden } = {}) {
    if (!levend || toestand.status === STATUS.GEEN_TOEGANG) return { ok: false, melding: { soort: 'toegang', tekst: MELDINGEN.toegang } };
    if (geenVerbinding()) {
      const melding = { soort: 'offline', tekst: MELDINGEN.offline };
      zet({ melding });
      return { ok: false, melding };
    }
    const g = generatie;
    // De optimistische wijziging blijft ook over ophaalrondes liggen die haar nog niet zagen (zie lagen).
    const laag = optimistisch ? { f: optimistisch, g, tot: Infinity } : null;
    if (laag) lagen.add(laag);
    if (optimistisch) zet(optimistisch(toestand));
    let r;
    try { r = await uitvoeren(); } catch (e) { r = { error: { onzeker: true, message: String(e?.message || e) } }; }
    if (laag) laag.tot = ++klok;   // het antwoord is binnen: een ronde die hierna begint, toont wat de server heeft
    if (!geldig(g)) { if (laag) lagen.delete(laag); return { ok: false, vervallen: true }; }
    if (r.error || r.conflict || r.verwijderd) {
      // Verwijderd (voegRijToe): niet geslaagd, maar geen fout om te tonen; de app voegt het onder een nieuwe UUID toe.
      const melding = r.verwijderd ? null : r.conflict ? { soort: 'conflict', tekst: MELDINGEN.conflict }
        : nietGevonden && r.error?.code === 'P0002' ? { soort: 'weg', tekst: nietGevonden } : meldingVoor(foutVan(r));
      if (r.conflict && laag) {
        // Iemand anders wijzigde dit net (bijvoorbeeld de partner vinkte dezelfde boodschap al af). Niet eerst terug naar de
        // eigen oude stand, want dan staat die boodschap even weer op de lijst: de volgende ronde toont de nieuwste versie en
        // laat de laag vallen. Lukt die ronde niet, dan alsnog alleen de eigen wijziging terugdraaien.
        zet({ melding });
        void vernieuw().then(() => { if (lagen.delete(laag) && geldig(g) && terugdraaien) zet(terugdraaien(toestand)); });
        return { ok: false, melding };
      }
      if (laag) lagen.delete(laag);
      if (terugdraaien) zet(terugdraaien(toestand));
      zet({ melding });
      vernieuw();
      return r.verwijderd ? { ok: false, verwijderd: true, ...(r.ids ? { ids: r.ids } : {}) } : { ok: false, melding };
    }
    zet({ melding: null });
    vernieuw();
    return { ok: true, data: r.data, count: r.count };
  }

  // Een toevoeging versturen (eerste keer of opnieuw, altijd met dezelfde UUID).
  function verzend(o) {
    if (o.soort === 'boodschap') {
      // Met een vakantie: de koppeling ontstaat in dezelfde transactie (zonder vakantie: precies de oude aanroep).
      // "Later nodig" (p_later) alleen als het gevraagd is; anders blijft de aanroep zoals hij was.
      return supabase.rpc('add_shopping_items', { p_household: huishoudenId, p_ids: [o.id], p_names: [o.naam], ...(o.tripId ? { p_trip: o.tripId } : {}), ...(o.later ? { p_later: true } : {}) });
    }
    if (o.soort === 'taak') {
      return supabase.from('tasks').insert({ id: o.id, household_id: huishoudenId, title: o.titel, ...o.velden }).select('id');
    }
    if (o.soort === 'vakantie') {
      return supabase.from('trips').insert({ id: o.id, household_id: huishoudenId, ...o.vakantie }).select('id');
    }
    if (o.soort === 'pakitem') {
      return supabase.from('trip_packing_items').insert({ id: o.id, household_id: huishoudenId, ...o.pakitem }).select('id');
    }
    if (o.soort === 'paklijst') {
      return supabase.from('trip_packing_lists').insert({ id: o.id, household_id: huishoudenId, ...o.paklijst }).select('id');
    }
    const a = o.afspraak;
    return supabase.rpc('save_event', {
      p_household: huishoudenId, p_id: o.id, p_version: null, p_start_date: a.start_date,
      p_start_time: a.start_time ?? null, p_end_date: a.end_date ?? null, p_end_time: a.end_time ?? null,
      p_visibility: a.visibility || 'household', p_title: a.title, p_location: a.location ?? null, p_notes: a.notes ?? null,
      p_preparation: a.preparation ?? null, p_participants: a.participant_ids ?? null,
      p_recurrence_freq: a.recurrence_freq ?? null, p_recurrence_until: a.recurrence_until ?? null,
    });
  }

  // Uitkomst van één poging: opgeslagen, onzeker (antwoord verloren) of mislukt (zeker niet opgeslagen).
  async function voerUit(o) {
    let r;
    try { r = await verzend(o); } catch { return { uitkomst: 'onzeker' }; }
    if (!r.error) return { uitkomst: 'opgeslagen', data: r.data };
    const fout = foutVan(r);
    if (onbekend(fout)) return { uitkomst: 'onzeker' };
    // Een taak of afspraak met dit id bestaat al: dan heeft een eerdere poging van deze opdracht het al
    // opgeslagen (boodschappen meldt de server zelf als "al_verwerkt").
    if (fout.code === '23505' && o.soort !== 'boodschap') {
      let c;
      try { c = await supabase.from(OPDRACHTEN[o.soort].tabel).select('id').eq('id', o.id).eq('household_id', huishoudenId); }
      catch { return { uitkomst: 'onzeker' }; }
      if (c.error) return onbekend(foutVan(c)) ? { uitkomst: 'onzeker' } : { uitkomst: 'mislukt', fout: foutVan(c) };
      if (c.data.length === 1) return { uitkomst: 'opgeslagen' };
      // Een pakitem met dit id bestaat niet, maar dezelfde tekst staat al bij die persoon: deze opdracht is zeker niet
      // opgeslagen (had een eerdere poging hem opgeslagen, dan bestond dit id, ook na verwijderen).
      if (o.soort === 'pakitem' || o.soort === 'paklijst') return { uitkomst: 'mislukt', fout, zeker: true };
    }
    return { uitkomst: 'mislukt', fout };
  }

  async function voegToe(o) {
    if (!levend || toestand.status === STATUS.GEEN_TOEGANG) return { ok: false, melding: { soort: 'toegang', tekst: MELDINGEN.toegang } };
    const nieuw = openstaand.get(o.id) !== o;
    if (geenVerbinding()) {
      // Aantoonbaar offline: niets versturen. Een nieuwe toevoeging is dan zeker niet opgeslagen (de app
      // zet de invoer terug); een bestaande opdracht blijft zoals ze was.
      const melding = nieuw ? { soort: 'offline', tekst: MELDINGEN.offline } : { soort: 'onzeker', tekst: MELDINGEN.nogOnbevestigd };
      zet({ melding });
      return nieuw ? { ok: false, melding } : { ok: false, onzeker: o.staat === 'onzeker', geweigerd: o.staat === 'geweigerd', id: o.id, melding };
    }
    if (o.inhoudNietBewaard) {
      // Zonder inhoud valt er niets te versturen: eerst opnieuw invoeren (opnieuwInvoeren, dezelfde UUID).
      const melding = prive(o) ? { soort: 'prive', tekst: MELDINGEN.priveNietBewaard } : { soort: 'inhoud', tekst: MELDINGEN.inhoudNietBewaard };
      zet({ melding });
      return { ok: false, inhoudOntbreekt: true, id: o.id, melding };
    }
    const g = generatie;
    // Alleen versturen met de sessie van het account waarvoor de opdracht is gemaakt.
    const s = await supabase.auth.getSession();
    if (!geldig(g)) return { ok: false, vervallen: true };
    if (!gebruiker || s.data?.session?.user?.id !== gebruiker) {
      const melding = { soort: 'sessie', tekst: nieuw ? MELDINGEN.sessie : MELDINGEN.sessieBewaard };
      zet({ melding });
      return nieuw ? { ok: false, melding } : { ok: false, onzeker: o.staat === 'onzeker', geweigerd: o.staat === 'geweigerd', id: o.id, melding };
    }
    const l = OPDRACHTEN[o.soort].lijst;
    // Eerst vastleggen (geheugen en opslag), dan pas versturen: valt het antwoord weg of sluit de app,
    // dan blijft deze UUID bewaard.
    o.staat = 'verzenden';
    o.lopend = (o.lopend || 0) + 1;   // pogingen van deze opdracht die nog onderweg zijn
    openstaand.set(o.id, o);
    o.bewaard = bewaar(o);
    zet({ [l]: [...toestand[l].filter(x => x.id !== o.id), voorlopig(o)].sort(SORTEER[l]) });
    const u = await voerUit(o);
    o.lopend--;
    // Loopt er nog een andere poging (bijv. de eerste, waarvan het antwoord nog onderweg is), dan zegt de
    // uitkomst van deze poging niets over die andere: die kan al gecommit zijn. Dus geen zekerheid en niet
    // opruimen; de opdracht blijft onderweg en daarna onzeker.
    const andereLopen = o.lopend > 0;
    // De boekhouding van de opdracht (geheugen en opslag) wordt altijd bijgewerkt, ook na stop(): dat is
    // geen inhoud voor de cache. Cache en meldingen alleen in de eigen generatie.
    const nogBijgehouden = openstaand.get(o.id) === o;   // niet intussen bevestigd of vergeten
    const houd = staat => { if (nogBijgehouden) { o.staat = andereLopen ? 'verzenden' : staat; if (staat === 'onzeker') o.ooitOnzeker = true; o.bewaard = bewaar(o); } };
    let r;
    if (u.uitkomst === 'opgeslagen') {
      if (nogBijgehouden) vergeet(o.id);
      r = { ok: true, id: o.id, data: u.data };
    } else if (u.uitkomst === 'onzeker') {
      houd('onzeker');
      r = { ok: false, onzeker: true, id: o.id, melding: { soort: 'onzeker', tekst: MELDINGEN.onbevestigd } };
    } else if ((o.ooitOnzeker && !u.zeker) || andereLopen) {
      // Een mislukte poging bewijst niet dat een eerdere of nog lopende poging niet is opgeslagen: blijft onzeker.
      houd('onzeker');
      r = { ok: false, onzeker: true, id: o.id, melding: sessieFout(u.fout) ? { soort: 'sessie', tekst: MELDINGEN.sessieBewaard } : { soort: 'onzeker', tekst: MELDINGEN.nogOnbevestigd } };
    } else if (sessieFout(u.fout)) {
      // Eerste poging zeker niet uitgevoerd (verlopen sessie): bewaren voor na het inloggen.
      houd('geweigerd');
      r = { ok: false, geweigerd: true, id: o.id, melding: { soort: 'sessie', tekst: MELDINGEN.sessieBewaard } };
    } else {
      // Enige poging, zeker geweigerd (ongeldig, geen lid, ...): niets opgeslagen, niets te bewaren.
      if (nogBijgehouden) vergeet(o.id);
      // Een boodschap voor een vakantie die intussen verwijderd is: dat zeggen. (Bij een afspraak blijft P0002 bewust
      // neutraal "geen toegang", om een privé-afspraak niet te verraden; een echte toegangsfout geeft hier 42501.)
      const vakantieWeg = o.soort === 'boodschap' && o.tripId && u.fout?.code === 'P0002';
      const lijstWeg = o.soort === 'pakitem' && o.pakitem?.list_id && u.fout?.code === 'P0002';
      r = { ok: false, melding: vakantieWeg ? { soort: 'vakantie-weg', tekst: MELDINGEN.vakantieWeg }
        : lijstWeg ? { soort: 'weg', tekst: MELDINGEN.paklijstWeg } : meldingVoor(u.fout) };
    }
    if (!geldig(g)) return { ...r, vervallen: true };
    if (r.ok) {
      zet({ melding: null });
    } else if (openstaand.get(o.id) === o) {
      zet({ [l]: toestand[l].map(x => (x.id === o.id ? voorlopig(o) : x)), melding: r.melding });
    } else {
      zet({ [l]: zonderVoorlopig(toestand[l], o.id), melding: r.melding });
    }
    vernieuw();   // staat het er toch? Dan bevestigt de volgende ronde het.
    return r;
  }

  // Een nieuwe toevoeging. Staat er al een onbevestigde opdracht met dezelfde inhoud, dan wordt er niets
  // verstuurd en is een keuze nodig: opnieuw proberen (opnieuwProberen(id)) of bewust nieuw
  // ({ bewustNieuw: true }). Inhoud wordt nooit hergebruikt voor een andere opdracht.
  function nieuweToevoeging(o, { bewustNieuw = false } = {}) {
    if (!bewustNieuw && levend) {
      const sleutel = inhoudSleutel(o);
      const al = [...openstaand.values()].find(x => !x.inhoudNietBewaard && x.soort === o.soort && inhoudSleutel(x) === sleutel);
      if (al) {
        const melding = { soort: 'mogelijk-dubbel', tekst: MELDINGEN.mogelijkDubbel, id: al.id };
        zet({ melding });
        return Promise.resolve({ ok: false, mogelijkDubbel: al.id, melding });
      }
    }
    return voegToe({ ...o, staat: 'nieuw', ooitOnzeker: false });
  }

  // "Later nodig": expliciet (opties.later), of standaard voor een boodschap vanuit een vakantie.
  const laterVan = o => o.later ?? !!o.vakantie;

  // Opnieuw invoeren onder dezelfde UUID: de inhoud komt (weer) op de bestaande opdracht en die wordt verstuurd.
  // Bestaat de opdracht hier niet meer (intussen bevestigd of vergeten), dan toch met deze UUID: staat hij al op de
  // server, dan herkent die hem (taak en afspraak: het id bestaat al; boodschap: het opdrachtregister) en komt er
  // geen tweede. Inhoud wordt nooit op een andere UUID gezet.
  function opnieuwInvoeren(id, inhoud) {
    const bestaand = openstaand.get(id);
    if (bestaand && bestaand.soort !== inhoud.soort) return Promise.resolve({ ok: false, melding: { soort: 'ongeldig', tekst: MELDINGEN.ongeldig } });
    if (bestaand) {
      if (bestaand.inhoudNietBewaard) {
        if (inhoud.soort === 'boodschap') { bestaand.naam = inhoud.naam; if (inhoud.vakantie) bestaand.tripId = inhoud.vakantie; if (laterVan(inhoud)) bestaand.later = true; }
        else if (inhoud.soort === 'taak') { bestaand.titel = inhoud.titel; bestaand.velden = { ...inhoud.velden }; }
        else if (inhoud.soort === 'vakantie') bestaand.vakantie = { ...inhoud.vakantie };
        else if (inhoud.soort === 'pakitem') bestaand.pakitem = { ...inhoud.pakitem };
        else if (inhoud.soort === 'paklijst') bestaand.paklijst = { ...inhoud.paklijst };
        else bestaand.afspraak = { ...inhoud.afspraak };
        delete bestaand.inhoudNietBewaard;
      }
      return voegToe(bestaand);
    }
    const nieuw = inhoud.soort === 'boodschap' ? { soort: 'boodschap', id, naam: inhoud.naam, ...(inhoud.vakantie ? { tripId: inhoud.vakantie } : {}), ...(laterVan(inhoud) ? { later: true } : {}) }
      : inhoud.soort === 'taak' ? { soort: 'taak', id, titel: inhoud.titel, velden: { ...inhoud.velden } }
        : inhoud.soort === 'vakantie' ? { soort: 'vakantie', id, vakantie: { ...inhoud.vakantie } }
          : inhoud.soort === 'pakitem' ? { soort: 'pakitem', id, pakitem: { ...inhoud.pakitem } }
            : inhoud.soort === 'paklijst' ? { soort: 'paklijst', id, paklijst: { ...inhoud.paklijst } }
            : { soort: 'afspraak', id, afspraak: { ...inhoud.afspraak } };
    return voegToe({ ...nieuw, staat: 'nieuw', ooitOnzeker: false });
  }

  // Uitdrukkelijk vergeten (alleen op dit toestel). Mag ook na stop() of zonder toegang.
  function vergeetOpdracht(id) {
    if (!gebruiker) return false;
    metOpslag();
    const o = openstaand.get(id) || leesOpslag().get(id);
    if (!o) return false;
    vergeet(id);
    if (levend) {
      const l = OPDRACHTEN[o.soort].lijst;
      zet({ [l]: zonderVoorlopig(toestand[l], id), melding: null });
    } else {
      toestand = { ...toestand, bewaardOpToestel: openstaand.size };
      opWijziging(toestand);
    }
    return true;
  }

  // Update met versiecontrole: raakt hij 0 rijen, dan was de versie verouderd (of de rij weg) = conflict.
  // kolommen: wat terugkomt (met 'id,version' kent de app de nieuwe versie, nodig om een verwijdering ongedaan te maken).
  async function bijwerkenMetVersie(tabel, id, versie, velden, kolommen = 'id') {
    const r = await supabase.from(tabel).update(velden).eq('id', id).eq('version', versie).select(kolommen);
    if (r.error) return r;
    return r.data.length === 1 ? r : { conflict: true };
  }

  const vervang = (lijst, id, f) => lijst.map(x => (x.id === id ? f(x) : x));
  const terugZetten = (lijst, item, l) => (lijst.some(x => x.id === item.id) ? lijst : [...lijst, item].sort(SORTEER[l]));

  // Een fout 23505 bij het herstellen van iets dat er intussen al (opnieuw) is: voor een koppeling is dat het gewenste
  // eindresultaat (geslaagd); voor een pakitem niet (melding "dubbel", U1).
  const dubbelIsGoed = uitvoeren => async () => {
    const r = await uitvoeren();
    return r.error?.code === '23505' ? { data: [] } : r;
  };
  // Toevoegen met een vaste UUID van de app. Bestaat die al (23505: een eerdere poging kwam aan), dan telt dat alleen als
  // geslaagd zolang de rij er nog staat. Verwijderde iemand haar intussen: { verwijderd: true }, zie schrijf.
  const voegRijToe = (tabel, rij) => async () => {
    const r = await supabase.from(tabel).insert(rij).select('id,version');
    if (r.error?.code !== '23505') return r;
    const nu = await supabase.from(tabel).select('id,version,deleted_at').eq('id', rij.id).eq('household_id', huishoudenId).maybeSingle();
    if (nu.error) return nu;
    return nu.data && !nu.data.deleted_at ? { data: [nu.data] } : { verwijderd: true };
  };
  // Idem voor regels van een notitie, die samen gaan: `ids` zijn de regels die er niet meer staan.
  const voegRegelsToe = rijen => async () => {
    const r = await supabase.from('note_items').insert(rijen).select('id,version');
    if (r.error?.code !== '23505') return r;
    const nu = await supabase.from('note_items').select('id').eq('household_id', huishoudenId).in('id', rijen.map(x => x.id)).is('deleted_at', null);
    if (nu.error) return nu;
    const ids = rijen.map(x => x.id).filter(id => !nu.data.some(x => x.id === id));
    return ids.length ? { verwijderd: true, ids } : { data: nu.data };
  };
  // Een koppeling is er ook als een ander dezelfde notitie al aan hetzelfde doel koppelde (met een andere id).
  const voegKoppelingToe = rij => async () => {
    const r = await supabase.from('note_links').insert(rij).select('id,version');
    if (r.error?.code !== '23505') return r;
    let q = supabase.from('note_links').select('id,version').eq('household_id', huishoudenId).eq('note_id', rij.note_id).eq('target', rij.target);
    if (rij.trip_id) q = q.eq('trip_id', rij.trip_id);
    if (rij.plan_id) q = q.eq('plan_id', rij.plan_id);
    const nu = await q.is('deleted_at', null);
    if (nu.error) return nu;
    return nu.data.length ? { data: nu.data } : { verwijderd: true };
  };
  const deels = n => ({ soort: 'deels', tekst: n === 1
    ? '1 item bleef staan omdat iemand het intussen had aangepast.'
    : `${n} items bleven staan omdat iemand ze intussen had aangepast.` });

  // Vinkjes van een lijst items in één keer zetten (set_packed). Geeft per item de nieuwe versie of "overgeslagen".
  async function zetVinkjes(vakantieId, items, { optimistisch, terugdraaien }) {
    const r = await schrijf(() => supabase.rpc('set_packed', { p_household: huishoudenId, p_trip: vakantieId, p_items: items }), { optimistisch, terugdraaien });
    if (!r.ok) return r;
    const per = new Map((r.data || []).map(x => [x.id, x]));
    return { ok: true, per, overgeslagen: items.filter(i => per.get(i.id)?.outcome !== 'gezet').length };
  }

  const acties = {
    // opties.vakantie: de boodschap is (ook) voor deze vakantie (koppeling in dezelfde transactie).
    // opties.later: bij "Later nodig" (standaard ja met een vakantie, anders nee).
    boodschapToevoegen(naam, opties = {}) {
      const { vakantie, later, ...rest } = opties || {};
      return nieuweToevoeging({ soort: 'boodschap', id: nieuweId(), naam, ...(vakantie ? { tripId: vakantie } : {}),
        ...(laterVan({ vakantie, later }) ? { later: true } : {}) }, rest);
    },
    boodschapAfvinken(item) {
      const checked_at = item.checked_at ? null : new Date().toISOString();
      return schrijf(() => bijwerkenMetVersie('shopping_items', item.id, item.version, { checked_at }), {
        optimistisch: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, checked_at, wachtend: true })) }),
        terugdraaien: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, checked_at: item.checked_at, wachtend: false })) }),
      });
    },
    boodschapHernoemen(item, naam, versie = item.version) {
      return schrijf(() => bijwerkenMetVersie('shopping_items', item.id, versie, { name: naam }), {
        optimistisch: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, name: naam, wachtend: true })) }),
        terugdraaien: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, name: item.name, wachtend: false })) }),
      });
    },
    // Tussen "Nu te kopen" en "Later nodig": dezelfde boodschap, alleen een andere lijst.
    boodschapLater(item, later, versie = item.version) {
      return schrijf(() => bijwerkenMetVersie('shopping_items', item.id, versie, { deferred: !!later }, 'id,version'), {
        optimistisch: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, deferred: !!later, wachtend: true })) }),
        terugdraaien: t => ({ boodschappen: vervang(t.boodschappen, item.id, x => ({ ...x, deferred: !!item.deferred, wachtend: false })) }),
      });
    },
    boodschapVerwijderen(item) {
      return schrijf(() => bijwerkenMetVersie('shopping_items', item.id, item.version, { deleted_at: new Date().toISOString() }), {
        optimistisch: t => ({ boodschappen: t.boodschappen.filter(x => x.id !== item.id) }),
        terugdraaien: t => ({ boodschappen: terugZetten(t.boodschappen, item, 'boodschappen') }),
      });
    },
    taakToevoegen(titel, velden = {}, opties) {
      return nieuweToevoeging({ soort: 'taak', id: nieuweId(), titel, velden: { ...velden } }, opties);
    },
    // Titel, datum, wie het oppakt (of een ander veld, zoals P7c trip_visibility) wijzigen, met de versie waarmee de
    // gebruiker begon. Alleen de meegegeven velden gaan mee.
    taakBijwerken(taak, velden, versie = taak.version) {
      return schrijf(() => bijwerkenMetVersie('tasks', taak.id, versie, velden), {
        optimistisch: t => ({ taken: vervang(t.taken, taak.id, x => ({ ...x, ...velden, wachtend: true })) }),
        terugdraaien: t => ({ taken: vervang(t.taken, taak.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, taak[k]])), wachtend: false })) }),
      });
    },
    // vandaag: de dag die de app als "vandaag" toont (jjjj-mm-dd); zonder: de lokale datum van dit toestel.
    taakAfvinken(taak, vandaag) {
      const done_on = taak.done_on ? null : (vandaag ?? lokaleDatum());
      const done_by_member_id = done_on ? toestand.lid?.member_id ?? null : null;
      return schrijf(() => bijwerkenMetVersie('tasks', taak.id, taak.version, { done_on, done_by_member_id }), {
        optimistisch: t => ({ taken: vervang(t.taken, taak.id, x => ({ ...x, done_on, wachtend: true })) }),
        terugdraaien: t => ({ taken: vervang(t.taken, taak.id, x => ({ ...x, done_on: taak.done_on, wachtend: false })) }),
      });
    },
    taakVerwijderen(taak) {
      return schrijf(() => bijwerkenMetVersie('tasks', taak.id, taak.version, { deleted_at: new Date().toISOString() }), {
        optimistisch: t => ({ taken: t.taken.filter(x => x.id !== taak.id) }),
        terugdraaien: t => ({ taken: terugZetten(t.taken, taak, 'taken') }),
      });
    },
    // Afspraak maken (zonder versie: een toevoeging met vaste UUID) of bijwerken (met de versie
    // waarmee de gebruiker begon).
    // Een opgegeven id is zelf de opdrachtidentiteit: dezelfde id = dezelfde opdracht (ook om de inhoud van
    // een privé-afspraak opnieuw in te voeren die niet op het toestel bewaard is).
    afspraakBewaren(a, opties) {
      if (a.version == null) {
        if (a.id) return opnieuwInvoeren(a.id, { soort: 'afspraak', afspraak: { ...a } });
        return nieuweToevoeging({ soort: 'afspraak', id: nieuweId(), afspraak: { ...a } }, opties);
      }
      return schrijf(() => supabase.rpc('save_event', {
        p_household: huishoudenId, p_id: a.id, p_version: a.version, p_start_date: a.start_date,
        p_start_time: a.start_time ?? null, p_end_date: a.end_date ?? null, p_end_time: a.end_time ?? null,
        p_visibility: a.visibility || 'household', p_title: a.title, p_location: a.location ?? null, p_notes: a.notes ?? null,
        p_preparation: a.preparation ?? null, p_participants: a.participant_ids ?? null,
        p_recurrence_freq: a.recurrence_freq ?? null, p_recurrence_until: a.recurrence_until ?? null,
      }));
    },
    afspraakVerwijderen(a) {
      return schrijf(() => supabase.rpc('delete_event', { p_id: a.id, p_version: a.version }));
    },
    // Eén voorkomen van een reeks wijzigen: de server maakt er een losse afspraak van (met dit id) en zet
    // een uitzondering op de reeks. Zichtbaarheid en herhaling volgen de reeks.
    afspraakVoorkomenWijzigen(reeksId, datum, a) {
      return schrijf(() => supabase.rpc('edit_occurrence', {
        p_series: reeksId, p_original_date: datum, p_id: a.id || nieuweId(), p_start_date: a.start_date,
        p_start_time: a.start_time ?? null, p_end_date: a.end_date ?? null, p_end_time: a.end_time ?? null,
        p_title: a.title, p_location: a.location ?? null, p_notes: a.notes ?? null, p_preparation: a.preparation ?? null,
        p_participants: a.participant_ids ?? null,
      }));
    },
    // Eén voorkomen van een reeks verwijderen (een uitzondering op de reeks).
    afspraakVoorkomenVerwijderen(reeksId, datum) {
      return schrijf(() => supabase.rpc('delete_occurrence', { p_series: reeksId, p_date: datum }));
    },

    // ---- Vakanties (F8, docs/thuisplanner-vakanties.md §14) ----
    // Een vakantie toevoegen: een opdracht met vaste UUID (opnieuw proberen maakt nooit dubbel).
    // v: { name, start_date?, end_date?, destination?, notes?, task_visibility? }
    // task_visibility (P7c) alleen als het gezet is; anders geldt de standaard van de database ('two_weeks').
    vakantieToevoegen(v, opties) {
      const vakantie = { name: v.name, start_date: v.start_date ?? null, end_date: v.end_date ?? null,
        destination: v.destination ?? null, ...(v.notes != null ? { notes: v.notes } : {}),
        ...(v.task_visibility != null ? { task_visibility: v.task_visibility } : {}) };
      return nieuweToevoeging({ soort: 'vakantie', id: nieuweId(), vakantie }, opties);
    },
    // Naam, datums, bestemming, notities of (P7c) task_visibility, met de versie waarmee de gebruiker begon. Alleen de
    // meegegeven velden gaan mee: een oude client overschrijft task_visibility dus nooit. data[0].version is nodig om een
    // wijziging ongedaan te maken (P7c: de standaard terugzetten is één schrijfactie op de vakantie).
    vakantieBijwerken(v, velden, versie = v.version) {
      return schrijf(() => bijwerkenMetVersie('trips', v.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ vakanties: vervang(t.vakanties, v.id, x => ({ ...x, ...velden, wachtend: true })).sort(SORTEER.vakanties) }),
        terugdraaien: t => ({ vakanties: vervang(t.vakanties, v.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, v[k]])), wachtend: false })).sort(SORTEER.vakanties) }),
      });
    },
    // Verwijderen (markeren); data[0].version is nodig om het ongedaan te maken (vakantieHerstellen).
    vakantieVerwijderen(v) {
      return schrijf(() => bijwerkenMetVersie('trips', v.id, v.version, { deleted_at: new Date().toISOString() }, 'id,version'), {
        optimistisch: t => ({ vakanties: t.vakanties.filter(x => x.id !== v.id) }),
        terugdraaien: t => ({ vakanties: terugZetten(t.vakanties, v, 'vakanties') }),
      });
    },
    vakantieHerstellen(v, versie) {
      return schrijf(() => bijwerkenMetVersie('trips', v.id, versie, { deleted_at: null }, 'id,version'), {
        optimistisch: t => ({ vakanties: terugZetten(t.vakanties, v, 'vakanties') }),
        terugdraaien: t => ({ vakanties: t.vakanties.filter(x => x.id !== v.id) }),
      });
    },
    // Een afgelopen vakantie tonen: haar paklijst gaat mee in elke ophaalronde tot vakantieSluiten.
    // Geteld (review V-01): het scherm van die vakantie en het overnamevenster kunnen dezelfde vakantie tegelijk openen.
    vakantieOpenen(id) { geopend.set(id, (geopend.get(id) || 0) + 1); return vernieuw(); },
    vakantieSluiten(id) { const n = (geopend.get(id) || 0) - 1; if (n > 0) geopend.set(id, n); else geopend.delete(id); },

    // Een pakitem toevoegen voor een lid (lidId) of Gezamenlijk (null): een opdracht met vaste UUID. Staat dezelfde tekst
    // al bij die persoon, dan melding "dubbel" en niets toegevoegd.
    // opties.lijst: in een extra lijst (dan geen lid).
    pakitemToevoegen(vakantieId, lidId, naam, opties = {}) {
      const { lijst = null, ...rest } = opties || {};
      return nieuweToevoeging({ soort: 'pakitem', id: nieuweId(),
        pakitem: { trip_id: vakantieId, member_id: lijst ? null : lidId ?? null, name: naam, ...(lijst ? { list_id: lijst } : {}) } }, rest);
    },
    pakitemAfvinken(item) {
      const packed_at = item.packed_at ? null : new Date().toISOString();
      const packed_by_member_id = packed_at ? toestand.lid?.member_id ?? null : null;
      return schrijf(() => bijwerkenMetVersie('trip_packing_items', item.id, item.version, { packed_at, packed_by_member_id }), {
        optimistisch: t => ({ pakitems: vervang(t.pakitems, item.id, x => ({ ...x, packed_at, packed_by_member_id, wachtend: true })) }),
        terugdraaien: t => ({ pakitems: vervang(t.pakitems, item.id, x => ({ ...x, packed_at: item.packed_at, packed_by_member_id: item.packed_by_member_id, wachtend: false })) }),
      });
    },
    // Tekst aanpassen of verplaatsen naar een ander lid of Gezamenlijk ({ name?, member_id? }). Bestaat het daar al:
    // melding "dubbel" en er verandert niets (U1).
    pakitemBijwerken(item, velden, versie = item.version) {
      return schrijf(() => bijwerkenMetVersie('trip_packing_items', item.id, versie, velden), {
        optimistisch: t => ({ pakitems: vervang(t.pakitems, item.id, x => ({ ...x, ...velden, wachtend: true })) }),
        terugdraaien: t => ({ pakitems: vervang(t.pakitems, item.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, item[k]])), wachtend: false })) }),
      });
    },
    pakitemVerwijderen(item) {
      return schrijf(() => bijwerkenMetVersie('trip_packing_items', item.id, item.version, { deleted_at: new Date().toISOString() }, 'id,version'), {
        optimistisch: t => ({ pakitems: t.pakitems.filter(x => x.id !== item.id) }),
        terugdraaien: t => ({ pakitems: terugZetten(t.pakitems, item, 'pakitems') }),
      });
    },
    // Ongedaan maken van verwijderen. Staat er intussen een gelijk item: melding "dubbel", niets hersteld (U1).
    pakitemHerstellen(item, versie) {
      return schrijf(() => bijwerkenMetVersie('trip_packing_items', item.id, versie, { deleted_at: null }, 'id,version'), {
        optimistisch: t => ({ pakitems: terugZetten(t.pakitems, item, 'pakitems') }),
        terugdraaien: t => ({ pakitems: t.pakitems.filter(x => x.id !== item.id) }),
      });
    },

    // De paklijst van een eerdere vakantie overnemen: voor iedereen, één lid (lid) of alleen Gezamenlijk (gezamenlijk).
    // Aanvullend; wat er al staat, wordt overgeslagen. Onzeker (antwoord verloren)? Dan dezelfde `opdracht` opnieuw
    // meegeven: de server geeft dan dezelfde items terug en maakt niets dubbel (U2).
    // lijsten: de extra lijsten van de bronvakantie die mee moeten (alleen bij iedereen). Bestaat er al een lijst met die
    // naam, dan wordt die aangevuld. Geeft ook `nieuweLijsten`: lijsten die deze overname maakte (voor ongedaan maken).
    async paklijstOvernemen({ van, naar, lid = null, gezamenlijk = false, lijsten = null, opdracht = null }) {
      const opdr = opdracht || nieuweId();
      const voor = new Set(toestand.paklijsten.filter(x => x.trip_id === naar).map(x => x.id));
      const r = await schrijf(() => supabase.rpc('copy_packing_items', { p_household: huishoudenId, p_command: opdr,
        p_from_trip: van, p_to_trip: naar, p_member: lid, p_gezamenlijk: !!gezamenlijk, ...(lijsten?.length ? { p_lists: lijsten } : {}) }));
      if (!r.ok && r.melding?.soort === 'onzeker') {
        const melding = { soort: 'onzeker', tekst: MELDINGEN.overnemenOnzeker };
        zet({ melding });
        return { ...r, opdracht: opdr, melding };
      }
      const items = r.ok ? (r.data || []) : undefined;
      let nieuweLijsten = items ? [...new Set(items.map(x => x.list_id).filter(x => x && !voor.has(x)))] : undefined;
      // Review V-04: de functie geeft via de API hoogstens 1000 rijen terug (max_rows), en een lijst ID's in de adresregel
      // loopt rond 200 vast. Daarom: een overname is "deze vakantie + dit aanmaakmoment". De database zet created_at zelf
      // (guard_content: now(), de tijd van de transactie), dus alle items en nieuwe lijsten van één overname delen dat
      // moment, en een app kan het niet zetten. Eén ID is genoeg om het moment te vinden; het aantal komt van de server.
      let overname, aantal = items?.length ?? 0;
      if (items?.length) {
        const m = await supabase.from('trip_packing_items').select('created_at').eq('household_id', huishoudenId).eq('id', items[0].id).maybeSingle();
        if (!m.error && m.data?.created_at) {
          overname = { vakantie: naar, moment: m.data.created_at };
          const bij = q => q.eq('household_id', huishoudenId).eq('trip_id', naar).eq('created_at', overname.moment).is('deleted_at', null);
          const [t, l] = await Promise.all([
            bij(supabase.from('trip_packing_items').select('id', { count: 'exact', head: true })),
            bij(supabase.from('trip_packing_lists').select('id')),
          ]);
          if (!t.error && typeof t.count === 'number') aantal = t.count;
          if (!l.error) nieuweLijsten = [...new Set([...nieuweLijsten, ...(l.data || []).map(x => x.id)])];
        }
      }
      return { ...r, opdracht: opdr, items, aantal, overname, nieuweLijsten };
    },
    // Ongedaan maken van één overname (overname uit paklijstOvernemen: vakantie + aanmaakmoment): alleen de items van
    // díe overname, en alleen zolang niemand ze aanpaste (versie 1). Eén opdracht met een korte adresregel, dus alles of
    // niets en zonder grens van 1000 (review V-04). Wat intussen is aangepast, blijft staan en wordt gemeld.
    // nieuweLijsten: lijsten die die overname maakte; ze verdwijnen alleen als ze daarna leeg zijn (niemand voegde iets toe).
    async overnemenOngedaanMaken(overname, nieuweLijsten = []) {
      if (!overname?.vakantie || !overname?.moment) return { ok: true, verwijderd: 0, gebleven: 0 };
      const vanDeze = q => q.eq('household_id', huishoudenId).eq('trip_id', overname.vakantie).eq('created_at', overname.moment);
      const r = await schrijf(() => vanDeze(supabase.from('trip_packing_items').update({ deleted_at: new Date().toISOString() }, { count: 'exact' }))
        .eq('version', 1).is('deleted_at', null));
      if (!r.ok) return r;
      // Wat er van deze overname nog staat, is intussen aangepast (of door een ander teruggezet): dat blijft staan.
      const rest = await vanDeze(supabase.from('trip_packing_items').select('id', { count: 'exact', head: true })).is('deleted_at', null);
      if (nieuweLijsten?.length) {
        await vernieuw();
        for (const id of nieuweLijsten) {
          const l = toestand.paklijsten.find(x => x.id === id);
          if (l && l.version > 0 && !toestand.pakitems.some(x => x.list_id === id)) {
            await schrijf(() => supabase.rpc('delete_packing_list', { p_household: huishoudenId, p_list: id, p_version: l.version }));
          }
        }
      }
      const verwijderd = typeof r.count === 'number' ? r.count : 0;
      const gebleven = !rest.error && typeof rest.count === 'number' ? rest.count : 0;
      if (gebleven) zet({ melding: deels(gebleven) });
      return { ok: true, verwijderd, gebleven, melding: gebleven ? deels(gebleven) : null };
    },
    // Alle vinkjes van één lid (lidId), van Gezamenlijk (null) of van iedereen ('iedereen') weghalen. Geeft `terug`:
    // wat vinkjesTerugzetten nodig heeft om precies terug te zetten (moment en persoon).
    // groep: 'iedereen', een lid (id), Gezamenlijk (null: geen lid én geen lijst) of een extra lijst ({ lijst: id }).
    async vinkjesOpnieuw(vakantieId, groep) {
      const hoort = x => groep === 'iedereen' ? true
        : groep && typeof groep === 'object' ? x.list_id === groep.lijst
          : (x.member_id ?? null) === groep && (groep !== null || !x.list_id);
      const items = toestand.pakitems.filter(x => x.trip_id === vakantieId && x.packed_at && x.version > 0
        && !x.wachtend && !x.onzeker && !x.geweigerd && hoort(x));
      if (!items.length) return { ok: true, terug: [], overgeslagen: 0 };
      const ids = new Set(items.map(i => i.id));
      const r = await zetVinkjes(vakantieId, items.map(i => ({ id: i.id, version: i.version, packed: false })), {
        optimistisch: t => ({ pakitems: t.pakitems.map(x => (ids.has(x.id) ? { ...x, packed_at: null, packed_by_member_id: null, wachtend: true } : x)) }),
        terugdraaien: t => ({ pakitems: t.pakitems.map(x => { const i = items.find(y => y.id === x.id); return i ? { ...x, packed_at: i.packed_at, packed_by_member_id: i.packed_by_member_id, wachtend: false } : x; }) }),
      });
      if (!r.ok) return r;
      const terug = items.filter(i => r.per.get(i.id)?.outcome === 'gezet').map(i => ({ id: i.id, version: r.per.get(i.id).version,
        packed: true, packed_at: i.packed_at, packed_by: i.packed_by_member_id ?? null }));
      if (r.overgeslagen) zet({ melding: deels(r.overgeslagen) });
      return { ok: true, terug, overgeslagen: r.overgeslagen, melding: r.overgeslagen ? deels(r.overgeslagen) : null };
    },
    async vinkjesTerugzetten(vakantieId, terug) {
      if (!terug?.length) return { ok: true, overgeslagen: 0 };
      const per = new Map(terug.map(i => [i.id, i]));
      // Een inpakker die intussen geen actief lid meer is, kan de server niet terugzetten: dan de aanroeper.
      const actief = new Set(toestand.leden.filter(l => l.status === 'active').map(l => l.id));
      const r = await zetVinkjes(vakantieId, terug.map(i => ({ id: i.id, version: i.version, packed: true,
        ...(i.packed_at ? { packed_at: i.packed_at } : {}), ...(i.packed_by && actief.has(i.packed_by) ? { packed_by: i.packed_by } : {}) })), {
        optimistisch: t => ({ pakitems: t.pakitems.map(x => (per.has(x.id) ? { ...x, packed_at: per.get(x.id).packed_at, packed_by_member_id: per.get(x.id).packed_by, wachtend: true } : x)) }),
        terugdraaien: t => ({ pakitems: t.pakitems.map(x => (per.has(x.id) ? { ...x, packed_at: null, packed_by_member_id: null, wachtend: false } : x)) }),
      });
      if (!r.ok) return r;
      if (r.overgeslagen) zet({ melding: deels(r.overgeslagen) });
      return { ok: true, overgeslagen: r.overgeslagen, melding: r.overgeslagen ? deels(r.overgeslagen) : null };
    },

    // ---- Extra inpaklijsten (§20) ----
    // Een lijst toevoegen bij een vakantie: een opdracht met vaste UUID (opnieuw proberen maakt er nooit twee). Dezelfde
    // naam bij die vakantie, of de naam van een lid of "Gezamenlijk": de server weigert (melding "dubbel" of "ongeldig").
    paklijstToevoegen(vakantieId, naam, opties) {
      return nieuweToevoeging({ soort: 'paklijst', id: nieuweId(), paklijst: { trip_id: vakantieId, name: naam } }, opties);
    },
    paklijstHernoemen(lijst, naam, versie = lijst.version) {
      return schrijf(() => bijwerkenMetVersie('trip_packing_lists', lijst.id, versie, { name: naam }, 'id,version'), {
        optimistisch: t => ({ paklijsten: vervang(t.paklijsten, lijst.id, x => ({ ...x, name: naam, wachtend: true })) }),
        terugdraaien: t => ({ paklijsten: vervang(t.paklijsten, lijst.id, x => ({ ...x, name: lijst.name, wachtend: false })) }),
        nietGevonden: MELDINGEN.paklijstWeg,
      });
    },
    // Verwijderen: lijst en items samen (op de server in één transactie). Geeft data[0] = { version, items, outcome };
    // met die versie maakt paklijstHerstellen het ongedaan.
    paklijstVerwijderen(lijst) {
      const items = toestand.pakitems.filter(x => x.list_id === lijst.id);
      return schrijf(() => supabase.rpc('delete_packing_list', { p_household: huishoudenId, p_list: lijst.id, p_version: lijst.version }), {
        optimistisch: t => ({ paklijsten: t.paklijsten.filter(x => x.id !== lijst.id), pakitems: t.pakitems.filter(x => x.list_id !== lijst.id) }),
        terugdraaien: t => ({ paklijsten: terugZetten(t.paklijsten, lijst, 'paklijsten'),
          pakitems: [...t.pakitems.filter(x => x.list_id !== lijst.id), ...items].sort(SORTEER.pakitems) }),
        nietGevonden: MELDINGEN.paklijstWeg,
      });
    },
    // Herstellen: precies de items die met de lijst verdwenen. Intussen een lijst met dezelfde naam? Melding "dubbel".
    paklijstHerstellen(lijst, versie) {
      return schrijf(() => supabase.rpc('restore_packing_list', { p_household: huishoudenId, p_list: lijst.id, p_version: versie }), {
        optimistisch: t => ({ paklijsten: terugZetten(t.paklijsten, lijst, 'paklijsten') }),
        terugdraaien: t => ({ paklijsten: t.paklijsten.filter(x => x.id !== lijst.id) }),
        nietGevonden: MELDINGEN.paklijstWeg,
      });
    },

    // Een boodschap niet meer voor deze vakantie (alleen de koppeling; de boodschap blijft op de lijst).
    boodschapOntkoppelen(k) {
      return schrijf(() => bijwerkenMetVersie('trip_shopping_links', k.id, k.version, { deleted_at: new Date().toISOString() }, 'id,version'), {
        optimistisch: t => ({ vakantieKoppelingen: t.vakantieKoppelingen.filter(x => x.id !== k.id) }),
        terugdraaien: t => ({ vakantieKoppelingen: terugZetten(t.vakantieKoppelingen, k, 'vakantieKoppelingen') }),
      });
    },
    // Ongedaan maken van ontkoppelen. Is de boodschap intussen opnieuw gekoppeld, dan is dat al het gewenste resultaat.
    boodschapKoppelingHerstellen(k, versie) {
      return schrijf(dubbelIsGoed(() => bijwerkenMetVersie('trip_shopping_links', k.id, versie, { deleted_at: null }, 'id,version')), {
        optimistisch: t => ({ vakantieKoppelingen: terugZetten(t.vakantieKoppelingen, k, 'vakantieKoppelingen') }),
        terugdraaien: t => ({ vakantieKoppelingen: t.vakantieKoppelingen.filter(x => x.id !== k.id) }),
      });
    },
    // ---- Mijn spullen & Documenten (alleen met de optie spullen; docs/thuisplanner-spullen-documenten.md §14) ----
    // Toevoegen met een vaste UUID van de app: opnieuw proberen na een onzekere uitkomst maakt nooit een tweede (23505 =
    // er al = gelukt). Er is geen wachtrij voor later (zoals overal): offline wordt niets verstuurd.
    spulToevoegen(id, velden) {
      if (!spullen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('possessions', rij), {
        optimistisch: t => ({ spullen: [...t.spullen.filter(x => x.id !== id), { ...rij, version: 0, deleted_at: null, wachtend: true }].sort(SORTEER.spullen) }),
        terugdraaien: t => ({ spullen: t.spullen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    spulBijwerken(s, velden, versie = s.version) {
      return schrijf(() => bijwerkenMetVersie('possessions', s.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ spullen: vervang(t.spullen, s.id, x => ({ ...x, ...velden, wachtend: true })).sort(SORTEER.spullen) }),
        terugdraaien: t => ({ spullen: vervang(t.spullen, s.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, s[k]])), wachtend: false })).sort(SORTEER.spullen) }),
      });
    },
    // Naar de prullenbak (30 dagen terug te zetten) of terug: met de versie, zoals vakanties.
    spulVerwijderen(s) { return acties.spulBijwerken(s, { deleted_at: new Date().toISOString() }); },
    spulTerugzetten(s, versie = s.version) { return acties.spulBijwerken(s, { deleted_at: null }, versie); },
    // Fase 1 van uploaden: de rij op 'wacht' (de server zet de status; de client kan dat niet). Vaste UUID van de app.
    documentBegin(id, velden) {
      if (!spullen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(dubbelIsGoed(() => supabase.from('documents').insert(rij).select('id,version')), {
        optimistisch: t => ({ documenten: [...t.documenten.filter(x => x.id !== id), { ...rij, upload_status: 'wacht', version: 0, deleted_at: null, wachtend: true }].sort(SORTEER.documenten) }),
        terugdraaien: t => ({ documenten: t.documenten.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    documentBijwerken(d, velden, versie = d.version) {
      return schrijf(() => bijwerkenMetVersie('documents', d.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ documenten: vervang(t.documenten, d.id, x => ({ ...x, ...velden, wachtend: true })) }),
        terugdraaien: t => ({ documenten: vervang(t.documenten, d.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, d[k]])), wachtend: false })) }),
      });
    },
    documentVerwijderen(d) { return acties.documentBijwerken(d, { deleted_at: new Date().toISOString() }); },
    documentTerugzetten(d, versie = d.version) { return acties.documentBijwerken(d, { deleted_at: null }, versie); },
    // Koppelen: bestaat de actuele koppeling al (23505), dan is dat het gewenste resultaat.
    documentKoppelen(documentId, spulId, id) {
      if (!spullen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, document_id: documentId, possession_id: spulId };
      return schrijf(dubbelIsGoed(() => supabase.from('document_links').insert(rij).select('id,version')), {
        optimistisch: t => ({ documentKoppelingen: t.documentKoppelingen.some(x => x.document_id === documentId && x.possession_id === spulId) ? t.documentKoppelingen
          : [...t.documentKoppelingen, { ...rij, version: 0, wachtend: true }] }),
        terugdraaien: t => ({ documentKoppelingen: t.documentKoppelingen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    // Ontkoppelen: alleen de koppeling (deleted_at); het document blijft.
    documentOntkoppelen(k) {
      return schrijf(() => bijwerkenMetVersie('document_links', k.id, k.version, { deleted_at: new Date().toISOString() }, 'id,version'), {
        optimistisch: t => ({ documentKoppelingen: t.documentKoppelingen.filter(x => x.id !== k.id) }),
        terugdraaien: t => ({ documentKoppelingen: terugZetten(t.documentKoppelingen, k, 'documentKoppelingen') }),
      });
    },
    // ---- Plannen (alleen met de optie plannen; besluit 18, migratie 20261111120000) ----
    // Toevoegen met een vaste UUID van de app (23505 = er al = gelukt), zoals spullen. De taken van een plan zijn gewone
    // taken (taakToevoegen en taakBijwerken met plan_id, plan_section_id en started_on).
    planToevoegen(id, velden) {
      if (!plannen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('plans', rij), {
        optimistisch: t => ({ plannen: [...t.plannen.filter(x => x.id !== id), { member_ids: [], ...rij, version: 0, wachtend: true }].sort(SORTEER.plannen) }),
        terugdraaien: t => ({ plannen: t.plannen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    planBijwerken(p, velden, versie = p.version) {
      return schrijf(() => bijwerkenMetVersie('plans', p.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ plannen: vervang(t.plannen, p.id, x => ({ ...x, ...velden, wachtend: true })) }),
        terugdraaien: t => ({ plannen: vervang(t.plannen, p.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, p[k]])), wachtend: false })) }),
      });
    },
    // Verwijderen in één transactie op de server: de taken blijven als losse taken (standaard) of gaan mee (metTaken).
    // Geeft data[0] = { version, tasks, outcome }; met die versie zet planHerstellen het terug.
    planVerwijderen(p, metTaken = false) {
      const taken = toestand.taken.filter(x => x.plan_id === p.id);
      const onderdelen = toestand.planOnderdelen.filter(x => x.plan_id === p.id);
      return schrijf(() => supabase.rpc('delete_plan', { p_household: huishoudenId, p_plan: p.id, p_version: p.version, p_with_tasks: metTaken }), {
        optimistisch: t => ({
          plannen: t.plannen.filter(x => x.id !== p.id), planOnderdelen: t.planOnderdelen.filter(x => x.plan_id !== p.id),
          taken: metTaken ? t.taken.filter(x => x.plan_id !== p.id) : t.taken.map(x => (x.plan_id === p.id ? { ...x, plan_id: null, plan_section_id: null } : x)),
        }),
        terugdraaien: t => ({
          plannen: terugZetten(t.plannen, p, 'plannen'), planOnderdelen: [...t.planOnderdelen.filter(x => x.plan_id !== p.id), ...onderdelen].sort(SORTEER.planOnderdelen),
          taken: [...t.taken.filter(x => !taken.some(y => y.id === x.id)), ...taken].sort(SORTEER.taken),
        }),
        nietGevonden: MELDINGEN.toegang,
      });
    },
    planHerstellen(p, versie) {
      return schrijf(() => supabase.rpc('restore_plan', { p_household: huishoudenId, p_plan: p.id, p_version: versie }), {
        optimistisch: t => ({ plannen: terugZetten(t.plannen, p, 'plannen') }),
        terugdraaien: t => ({ plannen: t.plannen.filter(x => x.id !== p.id) }),
      });
    },
    onderdeelToevoegen(id, velden) {
      if (!plannen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('plan_sections', rij), {
        optimistisch: t => ({ planOnderdelen: [...t.planOnderdelen.filter(x => x.id !== id), { position: 0, ...rij, version: 0, wachtend: true }].sort(SORTEER.planOnderdelen) }),
        terugdraaien: t => ({ planOnderdelen: t.planOnderdelen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    onderdeelBijwerken(o, velden, versie = o.version) {
      return schrijf(() => bijwerkenMetVersie('plan_sections', o.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ planOnderdelen: vervang(t.planOnderdelen, o.id, x => ({ ...x, ...velden, wachtend: true })).sort(SORTEER.planOnderdelen) }),
        terugdraaien: t => ({ planOnderdelen: vervang(t.planOnderdelen, o.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, o[k]])), wachtend: false })).sort(SORTEER.planOnderdelen) }),
      });
    },
    // Een onderdeel verwijderen: de taken blijven in het plan, zonder onderdeel (op de server in één transactie).
    onderdeelVerwijderen(o) {
      return schrijf(() => supabase.rpc('delete_plan_section', { p_household: huishoudenId, p_section: o.id, p_version: o.version }), {
        optimistisch: t => ({ planOnderdelen: t.planOnderdelen.filter(x => x.id !== o.id),
          taken: t.taken.map(x => (x.plan_section_id === o.id ? { ...x, plan_section_id: null } : x)) }),
        terugdraaien: t => ({ planOnderdelen: terugZetten(t.planOnderdelen, o, 'planOnderdelen') }),
      });
    },
    // ---- Evenementen (alleen met de optie evenementen; migratie 20261211120000) ----
    // Toevoegen met een vaste UUID van de app (23505 = er al = gelukt), zoals Plannen. Wijzigen met versiecontrole.
    // Verwijderen = deleted_at (terugzetten: weer leeg); de lijsten en items van een verwijderd evenement blijven op de
    // server staan en komen met het evenement terug.
    evenementToevoegen(id, velden) {
      if (!evenementen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('occasions', rij), {
        optimistisch: t => ({ evenementen: [...t.evenementen.filter(x => x.id !== id), { description: null, archived_on: null, ...rij, version: 0, wachtend: true }].sort(SORTEER.evenementen) }),
        terugdraaien: t => ({ evenementen: t.evenementen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    // Ook archiveren (archived_on), verwijderen ({ deleted_at }) en terugzetten ({ deleted_at: null }).
    evenementBijwerken(e, velden, versie = e.version) {
      const weg = velden.deleted_at != null;
      return schrijf(() => bijwerkenMetVersie('occasions', e.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ evenementen: weg ? t.evenementen.filter(x => x.id !== e.id)
          : (t.evenementen.some(x => x.id === e.id) ? vervang(t.evenementen, e.id, x => ({ ...x, ...velden, wachtend: true })) : [...t.evenementen, { ...e, ...velden, wachtend: true }]).sort(SORTEER.evenementen) }),
        terugdraaien: t => ({ evenementen: weg ? terugZetten(t.evenementen, e, 'evenementen')
          : vervang(t.evenementen, e.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, e[k]])), wachtend: false })) }),
      });
    },
    evenementLijstToevoegen(id, velden) {
      if (!evenementen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('occasion_lists', rij), {
        optimistisch: t => ({ evenementLijsten: [...t.evenementLijsten.filter(x => x.id !== id), { due_date: null, position: 0, ...rij, version: 0, wachtend: true }].sort(SORTEER.evenementLijsten) }),
        terugdraaien: t => ({ evenementLijsten: t.evenementLijsten.filter(x => !(x.id === id && x.wachtend)) }),
        nietGevonden: MELDINGEN.evenementWeg,
      });
    },
    evenementLijstBijwerken(l, velden, versie = l.version) {
      const weg = velden.deleted_at != null;
      return schrijf(() => bijwerkenMetVersie('occasion_lists', l.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ evenementLijsten: weg ? t.evenementLijsten.filter(x => x.id !== l.id)
          : (t.evenementLijsten.some(x => x.id === l.id) ? vervang(t.evenementLijsten, l.id, x => ({ ...x, ...velden, wachtend: true })) : [...t.evenementLijsten, { ...l, ...velden, wachtend: true }]).sort(SORTEER.evenementLijsten) }),
        terugdraaien: t => ({ evenementLijsten: weg ? terugZetten(t.evenementLijsten, l, 'evenementLijsten')
          : vervang(t.evenementLijsten, l.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, l[k]])), wachtend: false })).sort(SORTEER.evenementLijsten) }),
      });
    },
    evenementItemToevoegen(id, velden) {
      if (!evenementen) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('occasion_items', rij), {
        optimistisch: t => ({ evenementItems: [...t.evenementItems.filter(x => x.id !== id), { done_at: null, done_by_member_id: null, ...rij, created_at: new Date().toISOString(), version: 0, wachtend: true }].sort(SORTEER.evenementItems) }),
        terugdraaien: t => ({ evenementItems: t.evenementItems.filter(x => !(x.id === id && x.wachtend)) }),
        nietGevonden: MELDINGEN.evenementWeg,
      });
    },
    // Hernoemen, verwijderen ({ deleted_at }) of terugzetten ({ deleted_at: null }), met versiecontrole.
    evenementItemBijwerken(i, velden, versie = i.version) {
      const weg = velden.deleted_at != null;
      return schrijf(() => bijwerkenMetVersie('occasion_items', i.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ evenementItems: weg ? t.evenementItems.filter(x => x.id !== i.id)
          : (t.evenementItems.some(x => x.id === i.id) ? vervang(t.evenementItems, i.id, x => ({ ...x, ...velden, wachtend: true })) : [...t.evenementItems, { ...i, ...velden, wachtend: true }].sort(SORTEER.evenementItems)) }),
        terugdraaien: t => ({ evenementItems: weg ? terugZetten(t.evenementItems, i, 'evenementItems')
          : vervang(t.evenementItems, i.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, i[k]])), wachtend: false })) }),
      });
    },
    // Afvinken of heropenen: een gewenste stand, geen omschakeling. De wijziging raakt alleen een item dat nog in de
    // andere stand staat; staat het er al zo (iemand anders was net eerder), dan is dat het gewenste resultaat. Zo
    // overschrijft gelijktijdig afvinken niets, en geeft het geen onnodige conflictmelding. Moment en persoon zet de server.
    evenementItemAfvinken(i, klaar) {
      const done_at = klaar ? new Date().toISOString() : null;
      return schrijf(async () => {
        let q = supabase.from('occasion_items').update({ done_at }).eq('id', i.id).eq('household_id', huishoudenId).is('deleted_at', null);
        q = klaar ? q.is('done_at', null) : q.not('done_at', 'is', null);
        const r = await q.select('id,version');
        return r.error ? r : { data: r.data };
      }, {
        optimistisch: t => ({ evenementItems: vervang(t.evenementItems, i.id, x => ({ ...x, done_at, done_by_member_id: klaar ? (t.lid?.member_id ?? null) : null, wachtend: true })) }),
        terugdraaien: t => ({ evenementItems: vervang(t.evenementItems, i.id, x => ({ ...x, done_at: i.done_at, done_by_member_id: i.done_by_member_id, wachtend: false })) }),
      });
    },
    // ---- Notities (alleen met de optie notities; besluit 22, migratie 20261213120000) ----
    // Toevoegen met een vaste UUID van de app (23505 = er al = gelukt): opnieuw proberen maakt niets dubbel. Er wordt niets
    // op het toestel bewaard; bij een mislukte toevoeging houdt het scherm de invoer vast.
    notitieToevoegen(id, velden) {
      if (!notities) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, ...velden };
      return schrijf(voegRijToe('notes', rij), {
        optimistisch: t => ({ notities: [...t.notities.filter(x => x.id !== id), { visibility: 'household', body: null, ...rij, version: 0, wachtend: true }] }),
        terugdraaien: t => ({ notities: t.notities.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    // Met versiecontrole: een ander die tegelijk de tekst wijzigde, geeft een conflict (niets wordt stil overschreven).
    // data[0].version is de nieuwe versie, voor de volgende keer bewaren.
    notitieBijwerken(n, velden, versie = n.version) {
      return schrijf(() => bijwerkenMetVersie('notes', n.id, versie, velden, 'id,version'), {
        optimistisch: t => ({ notities: vervang(t.notities, n.id, x => ({ ...x, ...velden, wachtend: true })) }),
        terugdraaien: t => ({ notities: vervang(t.notities, n.id, x => ({ ...x, ...Object.fromEntries(Object.keys(velden).map(k => [k, n[k]])), wachtend: false })) }),
      });
    },
    // Regels in één aanroep, met vaste UUID's: alles of niets.
    regelsToevoegen(notitieId, regels) {
      if (!notities || !regels.length) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rijen = regels.map(x => ({ id: x.id, household_id: huishoudenId, note_id: notitieId, name: x.name, position: x.position }));
      const ids = new Set(rijen.map(x => x.id));
      return schrijf(voegRegelsToe(rijen), {
        // Een regel die er al staat (opnieuw proberen) blijft zoals hij is, met zijn vinkje.
        optimistisch: t => ({ notitieRegels: [...t.notitieRegels,
          ...rijen.filter(x => !t.notitieRegels.some(y => y.id === x.id)).map(x => ({ ...x, checked_at: null, checked_by_member_id: null, version: 0, wachtend: true }))].sort(SORTEER.notitieRegels) }),
        terugdraaien: t => ({ notitieRegels: t.notitieRegels.filter(x => !(ids.has(x.id) && x.wachtend)) }),
      });
    },
    // Afvinken zonder versiecontrole: twee telefoons die dezelfde regel aanvinken, botsen niet. De server zet wie en wanneer.
    regelAfvinken(regel) {
      const checked_at = regel.checked_at ? null : new Date().toISOString();
      return schrijf(() => supabase.from('note_items').update({ checked_at }).eq('id', regel.id), {
        optimistisch: t => ({ notitieRegels: vervang(t.notitieRegels, regel.id, x => ({ ...x, checked_at, wachtend: true })) }),
        terugdraaien: t => ({ notitieRegels: vervang(t.notitieRegels, regel.id, x => ({ ...x, checked_at: regel.checked_at, wachtend: false })) }),
      });
    },
    regelHernoemen(regel, name, versie = regel.version) {
      return schrijf(() => bijwerkenMetVersie('note_items', regel.id, versie, { name }, 'id,version'), {
        optimistisch: t => ({ notitieRegels: vervang(t.notitieRegels, regel.id, x => ({ ...x, name, wachtend: true })) }),
        terugdraaien: t => ({ notitieRegels: vervang(t.notitieRegels, regel.id, x => ({ ...x, name: regel.name, wachtend: false })) }),
      });
    },
    regelVerwijderen(regel) {
      return schrijf(() => supabase.from('note_items').update({ deleted_at: new Date().toISOString() }).eq('id', regel.id), {
        optimistisch: t => ({ notitieRegels: t.notitieRegels.filter(x => x.id !== regel.id) }),
        terugdraaien: t => ({ notitieRegels: terugZetten(t.notitieRegels, regel, 'notitieRegels') }),
      });
    },
    regelHerstellen(regel) {
      return schrijf(() => supabase.from('note_items').update({ deleted_at: null }).eq('id', regel.id), {
        optimistisch: t => ({ notitieRegels: terugZetten(t.notitieRegels, regel, 'notitieRegels') }),
        terugdraaien: t => ({ notitieRegels: t.notitieRegels.filter(x => x.id !== regel.id) }),
      });
    },
    // doel: { target: 'shopping' } | { target: 'trip', trip_id } | { target: 'plan', plan_id }. Al gekoppeld = gelukt.
    notitieKoppelen(notitieId, doel, id) {
      if (!notities) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const rij = { id, household_id: huishoudenId, note_id: notitieId, ...doel };
      return schrijf(voegKoppelingToe(rij), {
        optimistisch: t => ({ notitieKoppelingen: [...t.notitieKoppelingen.filter(x => x.id !== id), { trip_id: null, plan_id: null, ...rij, version: 0, wachtend: true }] }),
        terugdraaien: t => ({ notitieKoppelingen: t.notitieKoppelingen.filter(x => !(x.id === id && x.wachtend)) }),
      });
    },
    notitieOntkoppelen(k) {
      return schrijf(() => supabase.from('note_links').update({ deleted_at: new Date().toISOString() }).eq('id', k.id), {
        optimistisch: t => ({ notitieKoppelingen: t.notitieKoppelingen.filter(x => x.id !== k.id) }),
        terugdraaien: t => ({ notitieKoppelingen: terugZetten(t.notitieKoppelingen, k, 'notitieKoppelingen') }),
      });
    },
    // Vastpinnen is persoonlijk: alleen de eigen rij. Eerst bijwerken; bestaat die nog niet, dan toevoegen met deze id.
    notitiePinnen(notitieId, memberId, pinned, id) {
      if (!notities) return Promise.resolve({ ok: false, melding: { soort: 'fout', tekst: MELDINGEN.fout } });
      const zelfde = x => x.note_id === notitieId && x.member_id === memberId;
      const oud = toestand.notitiePins.find(zelfde);
      return schrijf(async () => {
        const r = await supabase.from('note_pins').update({ pinned }).eq('note_id', notitieId).eq('member_id', memberId).select('id');
        if (r.error || r.data.length) return r;
        return dubbelIsGoed(() => supabase.from('note_pins').insert({ id, household_id: huishoudenId, note_id: notitieId, member_id: memberId, pinned }).select('id'))();
      }, {
        optimistisch: t => ({ notitiePins: [...t.notitiePins.filter(x => !zelfde(x)), { id: oud?.id ?? id, note_id: notitieId, member_id: memberId, pinned, version: oud?.version ?? 0 }] }),
        terugdraaien: t => ({ notitiePins: [...t.notitiePins.filter(x => !zelfde(x)), ...(oud ? [oud] : [])] }),
      });
    },
    // Een niet-bevestigde toevoeging waarvan de inhoud niet op dit toestel staat (P1), opnieuw invoeren onder
    // dezelfde UUID. inhoud: { soort: 'boodschap', naam } | { soort: 'taak', titel, velden } | { soort: 'afspraak', afspraak }.
    opnieuwInvoeren(id, inhoud) { return opnieuwInvoeren(id, inhoud); },
    // Een niet-bevestigde toevoeging opnieuw versturen: dezelfde opdracht, dezelfde UUID.
    opnieuwProberen(id) {
      const o = openstaand.get(id);
      if (!o) return Promise.resolve({ ok: false });
      return voegToe(o);
    },
    // Een onbevestigde opdracht uitdrukkelijk vergeten (alleen op dit toestel; staat ze al op de server,
    // dan blijft ze daar).
    vergeten(id) { return vergeetOpdracht(id); },
    meldingWeg() { zet({ melding: null }); },
  };

  return {
    start, stop, vernieuw, acties,
    verwerkSeintje: opSeintje,   // voor tests: een seintje aanbieden zoals het kanaal dat doet
    get toestand() { return toestand; },
    get statistiek() { return { ...verwerkt }; },
    get openstaand() { return [...openstaand.values()].map(o => ({ soort: o.soort, id: o.id, staat: o.staat, bewaard: !!o.bewaard, zonderInhoud: !!o.inhoudNietBewaard })); },
    vergeten: vergeetOpdracht,   // ook na stop() of zonder toegang
    get kanaalNaam() { return kanaalNaam; },
  };
}
