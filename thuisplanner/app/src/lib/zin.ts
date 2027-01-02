// Toevoegen in één zin (B1): wat bedoelt de gebruiker? Een pure functie zonder netwerk, zonder AI en zonder klok
// (alles rekent vanaf ctx.vandaag). Zie docs/thuisplanner-snelinvoer.md §4 (de regels) en §5 (besluiten V1 tot en met V6).
//
// Uitgangspunt: niets onzichtbaar aannemen. Alles wat herkend is, komt als onderdeel terug (het scherm toont het als knop);
// wat niet herkend is, blijft in de titel. Twijfel wordt een korte, zichtbare melding, geen stille keuze. Een onderdeel dat
// de gebruiker terugzet ("negeer"), blijft gewoon in de titel staan.
import { splitsBoodschappen } from './boodschappen';
import { isProduct } from './categorie';
import { maandagVan, plusDagen, vanDatum, isGeldigeDatum, naarDatum } from './datum';
import { regelUitKeuze, WEEKDAGEN as WEEKDAG_CODES, type HerhaalKeuze } from './taakreeks';
import type { Datum, Frequentie, Lid, LidId, Tijd } from './types';

export type Soort = 'afspraak' | 'taak' | 'boodschap';
/** Wat er in een zin herkend kan worden; elk onderdeel kan de gebruiker terugzetten in de titel. */
export type Onderdeel = 'datum' | 'tijd' | 'wie' | 'plek' | 'herhaling' | 'prive' | 'soortwoord' | 'vakantie';

export interface Context {
  vandaag: Datum;
  leden: Lid[];
  /** Namen die al op de boodschappenlijst staan (ook afgevinkt): zo'n hele zin is een boodschap. */
  bekendeBoodschappen?: string[];
  /** Waar de + vandaan komt: een dag in de Agenda, of Boodschappen. */
  standaard?: { soort?: Soort; datum?: Datum };
  /** Vakanties die je kunt kiezen (lopend en komend; zie kiesbareVakanties). Alleen "voor <volledige naam>" telt. */
  vakanties?: { id: string; naam: string }[];
  /** Herhalende taken aan (VITE_HERHAALTAKEN): een herhaling zonder tijd of plek is dan een taak ("elke vrijdag stofzuigen"). */
  herhaalTaken?: boolean;
  /** Wat iemand eerder koos (lib/plus.ts): de soort bij een omschrijving, en een lid (of niemand) bij een bijna-naam. */
  geleerd?: { soort: Record<string, Soort>; naam: Record<string, LidId | null> };
}

export interface Opties {
  /** Door de gebruiker gekozen soort (wint van alles). */
  soort?: Soort;
  /** De soort komt van een snelactie, gekozen vóór de zin er was: verjaardagen en een tijdstip in de zin blijven tellen. */
  viaActie?: boolean;
  /** Onderdelen die de gebruiker terugzette in de titel. */
  negeer?: ReadonlySet<Onderdeel>;
}

export interface Melding {
  soort: 'middag' | 'tijd-of-datum' | 'herhalende-taak' | 'boodschap-dag' | 'prive-geen-afspraak' | 'taak-meer-personen'
    | 'plek-geen-afspraak' | 'geen-titel' | 'onbekende-naam' | 'vakantie-afspraak' | 'vakantie-twijfel' | 'onbekende-vakantie'
    | 'datum-weekdag' | 'herhaling-kan-niet';
  tekst: string;
}

export interface Voorstel {
  soort: Soort;
  /** Titel zoals hij bewaard wordt (met hoofdletter). Bij een boodschap: de namen staan in `boodschappen`. */
  titel: string;
  /** Null: geen datum (een taak "ooit", of een boodschap). */
  datum: Datum | null;
  start?: Tijd;
  eind?: Tijd;
  wie: LidId[];
  plek?: string;
  herhaling?: { freq: Frequentie; tot: Datum | null };
  /** Alleen bij een herhalende taak (Context.herhaalTaken): het hele ritme, ook om de twee weken en op meer dagen. */
  taakHerhaling?: HerhaalKeuze;
  prive: boolean;
  /** Alleen bij een boodschap: de losse boodschappen. */
  boodschappen: string[];
  /** Wat in de zin herkend is (voor de knoppen en het terugzetten). */
  herkend: Onderdeel[];
  /** Wat niet uit de zin komt maar is aangenomen: zichtbaar anders getoond. */
  aangenomen: ('soort' | 'datum')[];
  meldingen: Melding[];
  /** Een woord na "met" of "voor" dat bijna een lid is ("Lyn" bij Lynn): alleen een voorstel, nooit vanzelf. */
  suggesties: { woord: string; lid: LidId; naam: string }[];
  /** De herkende vakantie (alleen bij een taak of boodschap). */
  vakantie: string | null;
  /** Meer vakanties met dezelfde naam: niets vanzelf koppelen; de gebruiker kiest (of zet het terug in de titel). */
  vakantieKeuze: string[];
  /** Een woord na "voor" dat bijna een vakantienaam is: alleen een voorstel, nooit vanzelf. */
  vakantieSuggestie?: { woord: string; naam: string };
  /** "Boodschappen halen" zonder te noemen wat (U2): de klus zelf, dus een taak. Het scherm biedt "Toch als boodschap". */
  boodschappenklus: boolean;
  /** De omschrijving zoals een eerdere keuze eronder bewaard wordt (Context.geleerd). */
  sleutel: string;
  /** De soort komt van een eerdere keuze. */
  geleerd: boolean;
  /** Per woord van de zin (na splitsen op witruimte): het onderdeel dat de kaart ermee gebruikt, of null. Voor de
   *  markering tijdens het typen (lib/markering.ts). */
  onderdeelPerWoord: (Onderdeel | null)[];
  /** Een ritme dat nog niet kan ("om de week"), zoals getypt: het item komt er één keer in, en de melding zegt dat. */
  ritmeKanNiet?: string;
}

const WEEKDAGEN: Record<string, number> = {
  zondag: 0, maandag: 1, dinsdag: 2, woensdag: 3, donderdag: 4, vrijdag: 5, zaterdag: 6,
  // Afkortingen; "ma" en "zo" bewust niet (gewone woorden: "zo snel", "ma" als moeder).
  di: 2, wo: 3, do: 4, vr: 5, za: 6,
};
const MAANDEN: Record<string, number> = {
  januari: 1, jan: 1, februari: 2, feb: 2, maart: 3, mrt: 3, april: 4, apr: 4, mei: 5, juni: 6, jun: 6, juli: 7, jul: 7,
  augustus: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, december: 12, dec: 12,
};
const FREQ: Record<string, Frequentie> = { dag: 'dagelijks', week: 'wekelijks', maand: 'maandelijks', jaar: 'jaarlijks' };
const FREQ_WOORD: Record<string, Frequentie> = { dagelijks: 'dagelijks', wekelijks: 'wekelijks', maandelijks: 'maandelijks', jaarlijks: 'jaarlijks' };
const ELKE = new Set(['elke', 'elk', 'iedere', 'ieder']);
/** Voor ritmes die nog niet kunnen: "om de 2 weken", "elke derde maandag", "twee keer per week". */
const TELWOORD = new Set(['twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'twaalf']);
const RANG = new Set(['andere', 'eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'laatste']);
const EENHEID = new Set(['dag', 'dagen', 'week', 'weken', 'maand', 'maanden', 'jaar', 'jaren']);
const RITME_WOORD = new Set(['werkdag', 'weekend', 'weekeinde', 'kwartaal', 'halfjaar']);
/** Ritmes die een taak wel kan (besluit 15) en een afspraak nog niet. "Elke tweede vrijdag" niet: dat kan ook per maand zijn. */
const OM_DE_WEEK = /^(om de (week|(2|twee) weken)|(elke|iedere) ((2|twee) weken|(andere|tweede) week)|(2|twee)-?wekelijks)$/;
const ELKE_WERKDAG = /^(elke|iedere) werkdag$/;
const TAAK_SOORT = { dagelijks: 'dagelijks', wekelijks: 'wekelijks', maandelijks: 'maandelijks', jaarlijks: 'jaarlijks' } as const;
const VANDAAG_WOORDEN = new Set(['vandaag', 'vanochtend', 'vanmorgen', 'vanmiddag', 'vanavond', 'vannacht']);
const MORGEN_WOORDEN = new Set(['morgen', 'morgenochtend', 'morgenvroeg', 'morgenmiddag', 'morgenavond']);
const BOODSCHAP_WOORDEN = new Set(['boodschap', 'boodschappen', 'kopen', 'halen']);
/** Na (of vóór) "boodschappen": samen een klus, geen ding om te kopen. */
const KLUS_WERKWOORDEN = new Set(['halen', 'doen', 'kopen', 'ophalen']);
const IEDEREEN = new Set(['iedereen', 'allemaal']);
/** Woorden die aan het begin of eind van een titel niets betekenen als het herkende stuk eromheen weg is. */
const LOS = new Set(['om', 'op', 'met', 'voor', 'en', 'van', 'vanaf', 'tot', 'de', 'het', 'in', 'bij', 'aan']);

interface Token { ruw: string; w: string; gebruikt: boolean; van?: Onderdeel }

const zonderAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = (s: string) => zonderAccent(s.toLowerCase()).replace(/^[("'“‘]+/, '').replace(/[,.;:!?)"'”’]+$/, '');
/** Een omschrijving of woord zoals het onthouden wordt: zonder hoofdletters, accenten en leestekens eromheen. */
export const sleutelVan = (s: string) => norm(s.trim());
const twee = (n: number) => String(n).padStart(2, '0');

function afstand(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

const WEEKDAG_NAAM = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

/** Eerstvolgende weekdag na vandaag (vandaag telt niet mee). */
function volgende(vandaag: Datum, dag: number): Datum {
  const nu = vanDatum(vandaag).getDay();
  return plusDagen(vandaag, ((dag - nu + 7) % 7) || 7);
}

/** Een dag en maand; ligt hij (zonder jaar) in het verleden, dan volgend jaar. */
function maakDatum(vandaag: Datum, d: number, m: number, j?: number): Datum | null {
  const jaar = j ?? Number(vandaag.slice(0, 4));
  let s = `${jaar}-${twee(m)}-${twee(d)}`;
  if (!isGeldigeDatum(s)) {
    if (j !== undefined) return null;
    // 29 februari in een gewoon jaar: het eerstvolgende schrikkeljaar.
    for (let k = 1; k <= 4 && !isGeldigeDatum(s); k++) s = `${jaar + k}-${twee(m)}-${twee(d)}`;
    return isGeldigeDatum(s) ? s : null;
  }
  if (j === undefined && s < vandaag) {
    const verder = `${jaar + 1}-${twee(m)}-${twee(d)}`;
    return isGeldigeDatum(verder) ? verder : maakDatum(vandaag, d, m, jaar + 4 - ((jaar + 1) % 4));
  }
  return s;
}

/** Een tijd als "16", "16:00", "16.30", "16u", "16uur", "9.30u". Geeft uren en minuten, of null. */
function leesTijd(w: string, kaal: boolean): { u: number; m: number; nul: boolean; minuten: boolean } | null {
  const t = w.replace(/u(ur)?$/, '');
  const r = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(t);
  if (!r) return null;
  if (!kaal && !r[2] && t === w) return null;   // een los getal is geen tijd (zonder "om", "van" of "u")
  const u = Number(r[1]), m = r[2] ? Number(r[2]) : 0;
  if (u > 23 || m > 59) return null;
  return { u, m, nul: r[1].length === 2 && r[1].startsWith('0'), minuten: !!r[2] };
}

/** "9-10" of "9:30-11": een tijdsbereik (begin vóór eind), anders null. */
function tijdreeks(w: string) {
  const r = /^(\d{1,2}(?:[:.]\d{2})?)-(\d{1,2}(?:[:.]\d{2})?)$/.exec(w);
  const a = r && leesTijd(r[1], true), b = r && leesTijd(r[2], true);
  return a && b && a.u * 60 + a.m < b.u * 60 + b.m ? { a, b } : null;
}
const isTijdreeks = (w: string) => !!tijdreeks(w);
const alsTijd = (u: number, m: number) => `${twee(u)}:${twee(m)}`;

export function begrijp(tekst: string, ctx: Context, opties: Opties = {}): Voorstel {
  const negeer = opties.negeer ?? new Set<Onderdeel>();
  const tokens: Token[] = tekst.trim().split(/\s+/).filter(Boolean).map(ruw => ({ ruw, w: norm(ruw), gebruikt: false }));
  const meldingen: Melding[] = [];
  const herkend = new Set<Onderdeel>();
  const meld = (m: Melding) => { if (!meldingen.some(x => x.soort === m.soort)) meldingen.push(m); };
  // Welk onderdeel nu woorden neemt: zo weet de markering welk woord bij welk onderdeel hoort.
  let bezig: Onderdeel = 'vakantie';
  const neem = (...i: number[]) => { for (const k of i) { tokens[k].gebruikt = true; tokens[k].van = bezig; } };
  const vrij = (i: number) => i >= 0 && i < tokens.length && !tokens[i].gebruikt;
  const w = (i: number) => (i >= 0 && i < tokens.length ? tokens[i].w : '');

  let datum: Datum | null = null;
  let start: Tijd | undefined, eind: Tijd | undefined;
  let prive = false;
  let herhaling: Voorstel['herhaling'];
  const wie: LidId[] = [];
  let iedereen = false;
  let plek: string | undefined;
  let plekVanaf = -1;
  let soortwoord = false;

  // Een uitgeschreven datum ("13 november", "13-11") op positie i, alleen als de woorden nog vrij zijn: "9-10" kan al een tijd zijn.
  function vasteDatum(i: number): { d: Datum; n: number } | null {
    const a = w(i), b = w(i + 1);
    if (!vrij(i)) return null;
    const dm = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/.exec(a);
    if (dm) { const d = maakDatum(ctx.vandaag, +dm[1], +dm[2], dm[3] ? +dm[3] : undefined); if (d) return { d, n: 1 }; }
    if (/^\d{1,2}$/.test(a) && b in MAANDEN && vrij(i + 1)) {
      const jaar = /^\d{4}$/.test(w(i + 2)) && vrij(i + 2) ? +w(i + 2) : undefined;
      const d = maakDatum(ctx.vandaag, +a, MAANDEN[b], jaar);
      if (d) return { d, n: jaar ? 3 : 2 };
    }
    return null;
  }

  // Een weekdag met een datum erachter ("vrijdag 13 november"): de datum wint van "de eerstvolgende vrijdag". Spreken ze
  // elkaar tegen, dan zegt de kaart dat.
  function weekdagMetDatum(i: number, dag: number, n: number): { d: Datum; n: number; botsing?: string } | null {
    const v = vasteDatum(i + n);
    if (!v) return null;
    const echt = vanDatum(v.d).getDay();
    return { d: v.d, n: n + v.n, botsing: echt === dag ? undefined : `Je schreef ${WEEKDAG_NAAM[dag]}, maar dit is een ${WEEKDAG_NAAM[echt]}.` };
  }

  const isAantal = (s: string) => TELWOORD.has(s) || (/^\d{1,2}$/.test(s) && Number(s) >= 2);
  const isWeekdag = (s: string) => s in WEEKDAGEN && s.length > 2;

  // Een ritme dat nog niet kan, vanaf positie i: welke woorden erbij horen en tot waar de aanhaling loopt. Een weekdag erin
  // ("elke eerste maandag van de maand") blijft vrij: die geeft straks de dag.
  function ritmeOp(i: number): { neem: number[]; tot: number } | null {
    const reeks = (n: number) => ({ neem: Array.from({ length: n }, (_, k) => i + k), tot: i + n });
    let r: { neem: number[]; tot: number } | null = null;
    if (w(i) === 'om' && w(i + 1) === 'de') {
      if (isAantal(w(i + 2)) && EENHEID.has(w(i + 3))) r = reeks(4);
      // "om de week te vieren" (of "om de week samen te eten") is geen ritme; een "te" verderop in de zin telt niet.
      else if (w(i + 2) in FREQ && w(i + 3) !== 'te' && !(w(i + 4) === 'te' && !/[,.;:]$/.test(tokens[i + 3].ruw))) r = reeks(3);
    } else if (ELKE.has(w(i))) {
      const a = w(i + 1), b = w(i + 2);
      if (RITME_WOORD.has(a)) r = reeks(2);
      else if (isAantal(a) && EENHEID.has(b)) r = reeks(3);
      else if (RANG.has(a) || /^\d{1,2}(e|de|ste)$/.test(a)) {
        if (b in FREQ) r = reeks(3);
        else if (isWeekdag(b)) r = { neem: [i, i + 1], tot: i + 3 };
        if (r && w(r.tot) === 'van' && (w(r.tot + 1) === 'de' || w(r.tot + 1) === 'het') && w(r.tot + 2) in FREQ) {
          r = { neem: [...r.neem, r.tot, r.tot + 1, r.tot + 2], tot: r.tot + 3 };
        }
      }
    } else if (/^(twee|drie|vier|vijf|zes|[2-9]|1\d)-?(dagelijks|wekelijks|maandelijks|jaarlijks)$/.test(w(i))) r = reeks(1);
    else if (isAantal(w(i)) && ['keer', 'x', 'maal'].includes(w(i + 1)) && w(i + 2) === 'per' && w(i + 3) in FREQ) r = reeks(4);
    else if (/^([2-9]x|1\dx|tweemaal|driemaal)$/.test(w(i)) && w(i + 1) === 'per' && w(i + 2) in FREQ) r = reeks(3);
    return r && r.neem.every(vrij) ? r : null;
  }

  // Meer weekdagen vanaf positie i: "dinsdag en donderdag", "ma, wo en vr", "di/do", "maandag t/m vrijdag". Alleen dagen die
  // aan elkaar vastzitten met een komma, "en" of "t/m"; een dag met een datum erachter hoort er niet bij. Null bij één dag.
  function weekdagenOp(i: number): { dag: number; dagen: number[]; neem: number[]; tot: number } | null {
    const DAG: Record<string, number> = { ...WEEKDAGEN, ma: 1, zo: 0 };
    const delen = w(i).split('/');
    if (vrij(i) && delen.length > 1 && delen.every(d => d in DAG)) return { dag: DAG[delen[0]], dagen: delen.map(d => DAG[d]), neem: [i], tot: i + 1 };
    // "ma" en "zo" zijn ook gewone woorden: alleen als de dag ernaast ook is afgekort ("ma, wo en vr") en het woord niet
    // aan een volgend woord vastzit: in "op di, zo vroeg mogelijk" is "zo" geen zondag. Na "en" sluit het de reeks af ("ma, wo en zo").
    const kort = w(i).length === 2;
    const losseDag = (k: number) => tokens[k].ruw.endsWith(',') || k === tokens.length - 1 || ['en', '&'].includes(w(k - 1))
      || ['en', '&', 't/m', 'tot', 'om'].includes(w(k + 1)) || !!leesTijd(w(k + 1), false);
    const isDag = (k: number) => vrij(k) && !vasteDatum(k + 1)
      && (w(k) in WEEKDAGEN || (kort && (w(k) === 'ma' || w(k) === 'zo') && losseDag(k)));
    if (!isDag(i)) return null;
    let eind = i;
    const dagen = [DAG[w(i)]];
    for (;;) {
      let k = eind + 1;
      const reeksDagen = w(k) === 't/m' || w(k) === 'tot';
      const komma = tokens[eind].ruw.endsWith(',');
      if (w(k) === 'en' || w(k) === '&' || w(k) === 't/m') k += 1;
      else if (w(k) === 'tot' && w(k + 1) === 'en' && w(k + 2) === 'met') k += 3;
      else if (!komma) break;
      if (ELKE.has(w(k)) || w(k) === 'op') k += 1;
      if (!isDag(k)) break;
      // "maandag t/m vrijdag": ook de dagen ertussen.
      if (reeksDagen) for (let d = (dagen[dagen.length - 1] + 1) % 7; d !== DAG[w(k)]; d = (d + 1) % 7) dagen.push(d);
      dagen.push(DAG[w(k)]);
      eind = k;
    }
    if (eind === i) return null;
    const idx = Array.from({ length: eind - i + 1 }, (_, k) => i + k);
    return idx.every(vrij) ? { dag: DAG[w(i)], dagen, neem: idx, tot: eind + 1 } : null;
  }
  // Staat er ook een gewone datum in de zin ("vanaf 10 november"), dan begint de reeks daar en niet op de eerste weekdag.
  // "tot <datum>" is de laatste keer, geen begin: alle woorden van die einddatum tellen niet mee, ook een weekdag
  // ervoor ("tot zondag 20 december").
  const eindDatumWoorden = () => {
    const uit = new Set<number>();
    tokens.forEach((_, k) => {
      if (w(k) !== 'tot') return;
      const d = datumOp(k + 1);   // zoals stap 3b de einddatum leest
      for (let j = k + 1; d && j < k + 1 + d.n; j++) uit.add(j);
    });
    return uit;
  };
  const eigenDatum = (bij: number[]) => {
    const eind = eindDatumWoorden();
    return tokens.some((_, k) => vrij(k) && !bij.includes(k) && !eind.has(k) && !(w(k) in WEEKDAGEN)
      && !(!negeer.has('tijd') && isTijdreeks(w(k))) && !!datumOp(k));
  };
  const zoalsGetypt = (van: number, tot: number) => tokens.slice(van, tot).map(t => t.ruw).join(' ').replace(/[,.;:!?]+$/, '');

  // Een datum op positie i (een of meer woorden); geeft het aantal gebruikte woorden of 0.
  function datumOp(i: number): { d: Datum; n: number; botsing?: string } | null {
    const a = w(i), b = w(i + 1);
    if (VANDAAG_WOORDEN.has(a)) return { d: ctx.vandaag, n: 1 };
    if (MORGEN_WOORDEN.has(a)) return { d: plusDagen(ctx.vandaag, 1), n: 1 };
    if (a === 'overmorgen') return { d: plusDagen(ctx.vandaag, 2), n: 1 };
    if ((a === 'aanstaande' || a === 'as' || a === 'a.s') && b in WEEKDAGEN) return weekdagMetDatum(i, WEEKDAGEN[b], 2) ?? { d: volgende(ctx.vandaag, WEEKDAGEN[b]), n: 2 };
    if (a === 'volgende' && b === 'week' && w(i + 2) in WEEKDAGEN) {
      const dag = WEEKDAGEN[w(i + 2)];
      const metDatum = weekdagMetDatum(i, dag, 3);
      if (metDatum) return metDatum;
      return { d: plusDagen(maandagVan(ctx.vandaag), 7 + ((dag + 6) % 7)), n: 3 };
    }
    if (a in WEEKDAGEN) return weekdagMetDatum(i, WEEKDAGEN[a], 1) ?? { d: volgende(ctx.vandaag, WEEKDAGEN[a]), n: 1 };
    return vasteDatum(i);
  }

  // 0. Vakantie: alleen "voor" gevolgd door de volledige naam van een lopende of komende vakantie (langste naam eerst),
  // vóór datum, plek en het splitsen: zo wordt "Kerst op Texel" geen datum of plek en komt de naam niet in de titel.
  // Een eenwoordsnaam die ook een lid is, laat het lid winnen. Twee vakanties met dezelfde naam: niets vanzelf koppelen.
  let vakantie: string | null = null;
  let vakantieKeuze: string[] = [];
  let vakIdx: number[] = [];
  let vakantieSuggestie: Voorstel['vakantieSuggestie'];
  if (!negeer.has('vakantie') && ctx.vakanties?.length) {
    const lidNamen = new Set(ctx.leden.map(l => zonderAccent(l.naam.toLowerCase())));
    const namen = ctx.vakanties.map(v => ({ v, d: v.naam.trim().split(/\s+/).map(norm).filter(Boolean) }))
      .filter(x => x.d.length && !(x.d.length === 1 && lidNamen.has(x.d[0])));
    for (let i = 0; i < tokens.length - 1 && !vakIdx.length; i++) {
      if (w(i) !== 'voor') continue;
      let lengte = 0, treffers: string[] = [];
      for (const { v, d } of namen) {
        if (!d.every((x, k) => w(i + 1 + k) === x)) continue;
        if (d.length > lengte) { lengte = d.length; treffers = [v.id]; } else if (d.length === lengte) treffers.push(v.id);
      }
      if (!lengte) continue;
      vakIdx = Array.from({ length: lengte + 1 }, (_, k) => i + k);
      neem(...vakIdx);
      herkend.add('vakantie');
      if (treffers.length === 1) vakantie = treffers[0];
      else {
        vakantieKeuze = treffers;
        const naam = ctx.vakanties.find(v => v.id === treffers[0])!.naam;
        meld({ soort: 'vakantie-twijfel', tekst: `Er zijn meer vakanties met de naam "${naam}": kies welke.` });
      }
    }
    // Bijna een vakantienaam (één letter anders), direct na "voor": alleen een voorstel.
    if (!vakIdx.length) {
      for (let i = 1; i < tokens.length && !vakantieSuggestie; i++) {
        if (w(i - 1) !== 'voor' || w(i).length < 4 || lidNamen.has(w(i))) continue;
        const bijna = namen.find(x => x.d.length === 1 && x.d[0].length >= 4 && afstand(x.d[0], w(i)) === 1);
        if (!bijna) continue;
        vakantieSuggestie = { woord: tokens[i].ruw.replace(/[,.;:!?]+$/, ''), naam: bijna.v.naam };
        meld({ soort: 'onbekende-vakantie', tekst: `"${vakantieSuggestie.woord}" is geen vakantie; het blijft in de titel.` });
      }
    }
  }

  // 1. Privé.
  bezig = 'prive';
  if (!negeer.has('prive')) {
    tokens.forEach((t, i) => { if (t.w === 'prive') { prive = true; neem(i); herkend.add('prive'); } });
  }

  // 2. Herhaling (met eventueel "tot <datum>"). Wat nog niet kan ("om de week", meer weekdagen), wordt herkend en gemeld: de
  // + maakt er niet stil iets anders van. Het ritme zelf hoort bij de herhalingsregels (TP-07 en TP-08).
  bezig = 'herhaling';
  const voorRitme = new Set(tokens.flatMap((t, i) => (t.gebruikt ? [i] : [])));
  let ritmeKanNiet: string | undefined;
  let meerDagen: string | undefined;
  // Van meer weekdagen gebruikt de kaart alleen de eerste, en geen enkele als er een eigen begindatum staat: de rest licht
  // dus niet op in het veld.
  const alleenEersteDag = (dagen: number[], eigen: boolean) => dagen.forEach((k, n) => { if (eigen || n > 0) doof(k); });
  // Een herhalende taak gebruikt die dagen wel allemaal: dan lichten ze weer op.
  const gedoofd = new Map<number, Onderdeel | undefined>();
  const doof = (k: number) => { gedoofd.set(k, tokens[k].van); tokens[k].van = undefined; };
  // Voor een taak: de gekozen dagen, het ritme dat alleen een taak kan, en de laatste keer.
  let ritmeDagen: number[] = [], taakRitme: HerhaalKeuze['soort'] | undefined, laatste: Datum | null = null, dagUitRitme = false;
  if (!negeer.has('herhaling')) {
    for (let i = 0; i < tokens.length && !ritmeKanNiet; i++) {
      const r = ritmeOp(i);
      if (!r) continue;
      ritmeKanNiet = zoalsGetypt(i, r.tot); neem(...r.neem); herkend.add('herhaling');
      const ritme = r.neem.map(w).join(' ');
      if (ctx.herhaalTaken && OM_DE_WEEK.test(ritme)) taakRitme = 'twee-weken';
      else if (ctx.herhaalTaken && ELKE_WERKDAG.test(ritme)) { taakRitme = 'wekelijks'; ritmeDagen = [1, 2, 3, 4, 5]; }
    }
    for (let i = 0; i < tokens.length && !ritmeKanNiet && !herhaling && !negeer.has('datum'); i++) {
      const d = vrij(i) && ELKE.has(w(i)) ? weekdagenOp(i + 1) : null;
      if (!d) continue;
      meerDagen = zoalsGetypt(i, d.tot); neem(i, ...d.neem); ritmeDagen = d.dagen;
      herhaling = { freq: 'wekelijks', tot: null }; herkend.add('herhaling');
      const eigen = eigenDatum([i, ...d.neem]);
      alleenEersteDag(d.neem, eigen);
      if (!eigen) { datum = volgende(ctx.vandaag, d.dag); dagUitRitme = true; herkend.add('datum'); }
    }
    for (let i = 0; i < tokens.length && !herhaling && !ritmeKanNiet; i++) {
      if (!vrij(i)) continue;
      let freq: Frequentie | undefined, n = 0, dag: number | undefined;
      if ((w(i) === 'elke' || w(i) === 'iedere' || w(i) === 'elk' || w(i) === 'ieder') && vrij(i + 1)) {
        if (w(i + 1) in FREQ) { freq = FREQ[w(i + 1)]; n = 2; }
        else if (w(i + 1) in WEEKDAGEN && w(i + 1).length > 2) { freq = 'wekelijks'; dag = WEEKDAGEN[w(i + 1)]; n = 2; }
      } else if (w(i) in FREQ_WOORD) { freq = FREQ_WOORD[w(i)]; n = 1; }
      if (!freq) continue;
      for (let k = 0; k < n; k++) neem(i + k);
      herhaling = { freq, tot: null };
      herkend.add('herhaling');
      if (dag !== undefined && !negeer.has('datum')) { datum = volgende(ctx.vandaag, dag); herkend.add('datum'); }
    }
    // "elke week op dinsdag en donderdag", "om de week op dinsdag en donderdag".
    if ((ritmeKanNiet || herhaling?.freq === 'wekelijks') && !datum && !negeer.has('datum')) {
      bezig = 'datum';   // de dagen zelf geven de eerste keer
      for (let i = 0; i < tokens.length; i++) {
        const d = weekdagenOp(i);
        if (!d) continue;
        if (!ritmeKanNiet) meerDagen = zoalsGetypt(i, d.tot);
        ritmeDagen = d.dagen;
        const op = vrij(i - 1) && w(i - 1) === 'op';
        neem(...d.neem); if (op) neem(i - 1);
        const eigen = eigenDatum(d.neem);
        alleenEersteDag(d.neem, eigen);
        if (op && eigen) doof(i - 1);
        if (!eigen) { datum = volgende(ctx.vandaag, d.dag); dagUitRitme = true; herkend.add('datum'); }
        break;
      }
    }
  }

  // Alles wat bij de herhaling hoort, ook de weekdagen erin.
  const ritmeWoorden = new Set(tokens.flatMap((t, i) => (t.gebruikt && !voorRitme.has(i) ? [i] : [])));

  // 3. Tijd (vóór de datum: "9-10" is een tijd, "18-10" een datum).
  bezig = 'tijd';
  const middag = (t: { u: number; m: number; nul: boolean; minuten: boolean }) => {
    // Besluit V2: 1 tot en met 6 uur wordt middag; zichtbaar gemeld.
    if (t.u >= 1 && t.u <= 6 && !t.nul) { meld({ soort: 'middag', tekst: `"${t.u}${t.minuten ? ':' + twee(t.m) : ''} uur" gelezen als ${alsTijd(t.u + 12, t.m)}.` }); return { ...t, u: t.u + 12 }; }
    return t;
  };
  if (!negeer.has('tijd')) {
    for (let i = 0; i < tokens.length && !start; i++) {
      if (!vrij(i)) continue;
      // "van 9 tot 10"
      if (w(i) === 'van' && vrij(i + 1) && w(i + 2) === 'tot' && vrij(i + 3)) {
        const a = leesTijd(w(i + 1), true), b = leesTijd(w(i + 3), true);
        if (a && b) {
          const a2 = middag(a); let b2 = b;
          if (b2.u * 60 + b2.m <= a2.u * 60 + a2.m && b2.u + 12 <= 23) b2 = { ...b2, u: b2.u + 12 };
          start = alsTijd(a2.u, a2.m); eind = alsTijd(b2.u, b2.m); neem(i, i + 1, i + 2, i + 3); break;
        }
      }
      // "9-10" of "9:30-11"
      const reeks = tijdreeks(w(i));
      if (reeks) {
        const { a, b } = reeks;
        {
          const a2 = middag(a); let b2 = b;
          if (b2.u * 60 + b2.m <= a2.u * 60 + a2.m && b2.u + 12 <= 23) b2 = { ...b2, u: b2.u + 12 };
          start = alsTijd(a2.u, a2.m); eind = alsTijd(b2.u, b2.m); neem(i);
          const dm = /^(\d{1,2})-(\d{1,2})$/.exec(w(i));
          if (dm && +dm[2] <= 12 && +dm[1] <= 31) meld({ soort: 'tijd-of-datum', tekst: `"${tokens[i].ruw}" gelezen als tijd (${start}–${eind}), niet als datum.` });
          break;
        }
      }
      // "om 16", "om 16:00 uur"
      if (w(i) === 'om' && vrij(i + 1)) {
        const t = leesTijd(w(i + 1), true);
        if (t) { const t2 = middag(t); start = alsTijd(t2.u, t2.m); neem(i, i + 1); if (w(i + 2) === 'uur') neem(i + 2); break; }
      }
      // "16:00", "16.00", "16u"
      const t = leesTijd(w(i), false);
      if (t) { const t2 = middag(t); start = alsTijd(t2.u, t2.m); neem(i); if (w(i + 1) === 'uur') neem(i + 1); break; }
    }
    if (start) herkend.add('tijd');
  }

  // 3b. "tot <datum>" na een herhaling (ergens in de zin): de laatste keer. Bij een ritme dat nog niet kan, is het ook geen dag.
  bezig = 'herhaling';
  if (herhaling || ritmeKanNiet) {
    for (let i = 0; i < tokens.length; i++) {
      if (!vrij(i) || w(i) !== 'tot') continue;
      const d = datumOp(i + 1);
      if (!d) continue;
      laatste = d.d;
      if (herhaling) herhaling.tot = d.d;
      neem(i); for (let k = 0; k < d.n; k++) neem(i + 1 + k);
      if (d.botsing) meld({ soort: 'datum-weekdag', tekst: d.botsing });
      break;
    }
  }

  // 4. Datum.
  bezig = 'datum';
  if (!negeer.has('datum') && !datum) {
    for (let i = 0; i < tokens.length; i++) {
      if (!vrij(i)) continue;
      const d = datumOp(i);
      if (!d) continue;
      let vrijAlles = true;
      for (let k = 0; k < d.n; k++) if (!vrij(i + k)) vrijAlles = false;
      if (!vrijAlles) continue;
      datum = d.d; for (let k = 0; k < d.n; k++) neem(i + k);
      if (d.botsing) meld({ soort: 'datum-weekdag', tekst: d.botsing });
      if (i > 0 && vrij(i - 1) && w(i - 1) === 'op') neem(i - 1);   // "op 18 oktober"
      herkend.add('datum');
      break;
    }
  }

  // 5. Personen: alleen de precieze naam van een lid (hele woorden; hoofdletters en accenten maken niet uit).
  bezig = 'wie';
  const leden = ctx.leden.map(l => ({ l, k: zonderAccent(l.naam.toLowerCase()) }));
  const suggesties: Voorstel['suggesties'] = [];
  const geleerdIdx = new Set<number>();   // een bijna-naam die eerder bevestigd is
  if (!negeer.has('wie')) {
    for (let i = 0; i < tokens.length; i++) {
      if (!vrij(i)) continue;
      if (IEDEREEN.has(w(i))) { iedereen = true; neem(i); if (vrij(i - 1) && w(i - 1) === 'met') neem(i - 1); continue; }
      if (w(i) === "z'n" && w(i + 1) === 'allen') { iedereen = true; neem(i, i + 1); if (vrij(i - 1) && w(i - 1) === 'met') neem(i - 1); continue; }
      const lid = leden.find(x => x.k === w(i));
      if (lid) {
        if (!wie.includes(lid.l.id)) wie.push(lid.l.id);
        neem(i);
        if (vrij(i - 1) && (w(i - 1) === 'met' || w(i - 1) === 'voor' || (w(i - 1) === 'en' && i >= 2 && tokens[i - 2].gebruikt))) neem(i - 1);
        continue;
      }
      // Bijna een lid, na "met" of "voor": alleen een voorstel.
      if ((w(i - 1) === 'met' || w(i - 1) === 'voor') && w(i).length >= 3) {
        const bijna = leden.find(x => x.k.length >= 3 && afstand(x.k, w(i)) === 1);
        // Eerder beantwoord: niet nog eens vragen.
        const eerder = bijna ? ctx.geleerd?.naam[w(i)] : undefined;
        if (eerder === null) continue;
        if (eerder && leden.some(x => x.l.id === eerder)) {
          if (!wie.includes(eerder)) wie.push(eerder);
          neem(i - 1, i); geleerdIdx.add(i);
          continue;
        }
        if (bijna && !suggesties.some(s => s.lid === bijna.l.id)) {
          suggesties.push({ woord: tokens[i].ruw.replace(/[,.;:!?]+$/, ''), lid: bijna.l.id, naam: bijna.l.naam });
          meld({ soort: 'onbekende-naam', tekst: `"${tokens[i].ruw.replace(/[,.;:!?]+$/, '')}" is geen lid van het huishouden; het blijft in de titel.` });
        }
      }
    }
    if (wie.length || iedereen) herkend.add('wie');
  }

  // 6. Plek: "in ..." of "bij ..." aan het eind van de zin, als daarna niets herkends meer komt.
  if (!negeer.has('plek')) {
    for (let i = 1; i < tokens.length - 1; i++) {
      if (!vrij(i) || (w(i) !== 'in' && w(i) !== 'bij')) continue;
      let alleenVrij = true;
      for (let k = i + 1; k < tokens.length; k++) if (!vrij(k)) alleenVrij = false;
      if (!alleenVrij) continue;
      plekVanaf = i;
      plek = tokens.slice(i + 1).map(t => t.ruw).join(' ').replace(/[,.;:!?]+$/, '');
      break;
    }
  }

  // 7. Woorden die zeggen dat het een boodschap is.
  const heeftLid = wie.length > 0;
  const soortwoordIdx: number[] = [];
  if (!negeer.has('soortwoord')) {
    tokens.forEach((t, i) => {
      if (!vrij(i)) return;
      if (BOODSCHAP_WOORDEN.has(t.w) || (t.w === 'boodschappen' && t.ruw.endsWith(':'))) soortwoordIdx.push(i);
      if (t.w === 'op' && w(i + 1) === 'de' && w(i + 2) === 'lijst') soortwoordIdx.push(i, i + 1, i + 2);
    });
    // "Lotte halen" is geen boodschap: met een lid erbij telt het woord niet.
    soortwoord = soortwoordIdx.length > 0 && !heeftLid;
  }
  // U2 (14 december 2026): "morgen boodschappen halen" noemt niets om te kopen. Dan is het de klus zelf: de woorden blijven
  // in de titel en het wordt een taak (met een tijd of herhaling: een afspraak). "Boodschappen halen: melk" blijft een boodschap.
  const klusIdx = tokens.findIndex((t, i) => vrij(i) && t.w === 'boodschappen' && !t.ruw.endsWith(':')
    && vrij(i + 1) && KLUS_WERKWOORDEN.has(w(i + 1)) && !tokens[i + 1].ruw.endsWith(':'));
  const boodschappenklus = soortwoord && klusIdx >= 0
    && tokens.every((t, i) => t.gebruikt || i === klusIdx || i === klusIdx + 1 || LOS.has(t.w) || (!!plek && i >= plekVanaf));
  if (boodschappenklus) soortwoord = false;

  // Wat overblijft, is de titel.
  let titelWoorden: number[] = [];
  const titelVan = (uitgezonderd: Set<number>) => {
    // Buiten de zin is er niets weggehaald: halverwege het typen ("op de") staat er vóór het eerste woord niets.
    const weg = (i: number) => i >= 0 && i < tokens.length && (tokens[i].gebruikt || uitgezonderd.has(i));
    const idx = tokens.map((_, i) => i).filter(i => !weg(i));
    // Een los woord ("om", "met", ...) aan de rand valt alleen weg als het aan een herkend stuk vastzat: "met Lyn" blijft.
    while (idx.length && LOS.has(tokens[idx[0]].w) && (idx.length === 1 || weg(idx[0] + 1))) idx.shift();
    while (idx.length && LOS.has(tokens[idx[idx.length - 1]].w) && (idx[idx.length - 1] === tokens.length - 1 || weg(idx[idx.length - 1] + 1) || weg(idx[idx.length - 1] - 1))) idx.pop();
    titelWoorden = idx;
    const delen = idx.map(i => tokens[i].ruw);
    const s = delen.join(' ').replace(/\s+([,.;:!?])/g, '$1').replace(/[,;:]+$/, '').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  const metPlek = new Set<number>(plek ? tokens.map((_, i) => i).filter(i => i >= plekVanaf) : []);

  // Een verjaardag ("Oma jarig 12 maart", "verjaardag Noor"): voorlopig een jaarlijks terugkerende afspraak voor de hele dag
  // (besluit Bas, 10 november 2026). Het woord blijft in de titel. Met een tijd erbij is het een gewone afspraak (een feestje);
  // de herhaling staat als herkend onderdeel in beeld en is met één tik weg te halen.
  const jarigWoord = (!opties.soort || (!!opties.viaActie && opties.soort === 'afspraak')) && tokens.some(t => t.w === 'jarig' || t.w === 'verjaardag');
  const jarig = jarigWoord && !herhaling && !ritmeKanNiet && !start && !negeer.has('herhaling');
  if (jarig) { herhaling = { freq: 'jaarlijks', tot: null }; herkend.add('herhaling'); }

  // De soort, in deze volgorde (snelinvoer §4.2): gekozen, boodschapwoord, tijd/plek/herhaling, waar je vandaan komt,
  // een bekende boodschap, anders een taak.
  const aangenomen: Voorstel['aangenomen'] = [];
  const bekend = new Set((ctx.bekendeBoodschappen ?? []).map(b => norm(b.trim())));
  const sleutel = sleutelVan(titelVan(new Set()));
  // Wat iemand eerder zelf koos, gaat voor onze eigen inschatting, maar niet voor wat er nu staat (een tijd, plek of
  // herhaling) of voor waar de + vandaan komt.
  const eerder = start || plek || herhaling || taakRitme || jarigWoord || ctx.standaard?.soort ? undefined : ctx.geleerd?.soort[sleutel];
  let soort: Soort;
  if (opties.soort) soort = opties.soort;
  else if (eerder) soort = eerder;
  else if (soortwoord) soort = 'boodschap';
  else if (boodschappenklus && !start && (!herhaling || ctx.herhaalTaken)) soort = 'taak';
  else if (start || plek || jarigWoord || (herhaling && !ctx.herhaalTaken)) soort = 'afspraak';
  else if (ctx.standaard?.soort) { soort = ctx.standaard.soort; aangenomen.push('soort'); }
  else if (titelVan(new Set()) && bekend.has(norm(titelVan(new Set())))) soort = 'boodschap';
  // Elk deel is een herkend product ("melk, bananen, luiers en brood"), zonder lid erbij: boodschappen.
  else if (!heeftLid && !datum && splitsBoodschappen(titelVan(new Set())).length > 0 && splitsBoodschappen(titelVan(new Set())).every(isProduct)) soort = 'boodschap';
  else soort = 'taak';
  // Een boodschap herhaalt niet: dan is het een taak, behalve als je zelf boodschap koos of schreef.
  if ((herhaling || taakRitme) && ctx.herhaalTaken && !opties.soort && !soortwoord && soort === 'boodschap') { soort = 'taak'; aangenomen.splice(0); }
  if (soortwoord && soort === 'boodschap') herkend.add('soortwoord');

  // Een herhalende taak: het hele ritme, met als dag de eerste keer. Alles wat een afspraak nog niet kan, kan hier wel.
  let taakHerhaling: HerhaalKeuze | undefined;
  if (ctx.herhaalTaken && soort === 'taak' && (herhaling || taakRitme)) {
    taakHerhaling = { soort: taakRitme ?? TAAK_SOORT[herhaling!.freq], dagen: WEEKDAG_CODES.filter((_, i) => ritmeDagen.includes((i + 1) % 7)).map(d => d.id), tot: laatste ?? '' };
    herhaling ??= { freq: 'wekelijks', tot: laatste };
    ritmeKanNiet = undefined; meerDagen = undefined;
    for (const [k, van] of gedoofd) tokens[k].van = van;
    // Kwam de dag uit de genoemde weekdagen, dan de eerste daarvan; anders vanaf de genoemde dag, of vanaf vandaag.
    const begin = dagUitRitme ? ritmeDagen.map(d => volgende(ctx.vandaag, d)).sort()[0] : datum ?? ctx.standaard?.datum ?? ctx.vandaag;
    if (!datum) aangenomen.push('datum');
    datum = regelUitKeuze(taakHerhaling, begin)!.datum;
  }

  // Gevolgen per soort, altijd zichtbaar.
  const uit = new Set<number>(soort === 'boodschap' && soortwoord ? soortwoordIdx : []);
  if (plek && soort === 'afspraak') { herkend.add('plek'); for (const i of metPlek) uit.add(i); } else if (plek) {
    if (soort === 'taak') meld({ soort: 'plek-geen-afspraak', tekst: `"${tokens[plekVanaf].ruw} ${plek}" blijft in de titel: een plek hoort bij een afspraak.` });
    plek = undefined;
  }
  const heleDag = !!herhaling && soort === 'afspraak' && !start && !opties.soort && !plek && !jarig;
  // Vooraan: de kaart toont hooguit één melding, en deze verandert wat er bewaard wordt.
  if (meerDagen && herhaling && soort === 'afspraak') {
    meldingen.unshift({ soort: 'herhaling-kan-niet', tekst: `Herhalen op meer dagen kan nog niet. Dit wordt ${heleDag ? 'een afspraak voor de hele dag, ' : ''}één dag per week; voeg de andere dagen apart toe.` });
  } else if (ritmeKanNiet || meerDagen) {
    meldingen.unshift({ soort: 'herhaling-kan-niet', tekst: `Herhalen kan zo nog niet ("${ritmeKanNiet ?? meerDagen}"): dit komt er één keer in.` });
  } else if (heleDag && !ctx.herhaalTaken) {
    meld({ soort: 'herhalende-taak', tekst: 'Herhalende taken kunnen nog niet; dit wordt een afspraak voor de hele dag.' });
  }
  if (opties.viaActie && soort !== 'afspraak' && !taakHerhaling && (herhaling || ritmeKanNiet)) {
    // Een snelactie koos de soort vooraf en herhalen kan daar nog niet: dat wordt gezegd, en de woorden blijven in de titel,
    // zodat een terugkerende klus niet ongemerkt eenmalig wordt.
    const over = meldingen.filter(m => m.soort !== 'herhaling-kan-niet');
    meldingen.splice(0, meldingen.length, { soort: 'herhaling-kan-niet',
      tekst: `${ctx.herhaalTaken && soort === 'taak' ? `Herhalen kan zo nog niet ("${ritmeKanNiet}")` : `Een ${soort} herhalen kan nog niet`}: dit komt er één keer in. De woorden blijven in de titel.` }, ...over);
    tokens.forEach((t, i) => { if (ritmeWoorden.has(i) || t.van === 'herhaling') t.gebruikt = false; });
    herhaling = undefined; ritmeKanNiet = undefined; meerDagen = undefined; herkend.delete('herhaling');
  }
  if (herhaling && soort !== 'afspraak' && !taakHerhaling) {
    herhaling = undefined;
    // Bij meer dagen blijft het onderdeel terug te zetten: de melding noemt het.
    if (meerDagen) ritmeKanNiet = meerDagen; else herkend.delete('herhaling');
  }
  if (prive && soort !== 'afspraak') { meld({ soort: 'prive-geen-afspraak', tekst: 'Privé kan alleen bij een afspraak.' }); prive = false; }
  if (soort === 'boodschap' && datum) {
    meld({ soort: 'boodschap-dag', tekst: 'Een dag bij een boodschap kan nog niet: hij komt op de lijst, zonder dag.' });
    datum = null; herkend.delete('datum');
  }
  if (soort !== 'afspraak' && start) {
    // Een snelactie koos de soort vooraf: het tijdstip past er niet bij, maar verdwijnt niet stil; het blijft in de titel.
    if (opties.viaActie) tokens.forEach(t => { if (t.gebruikt && t.van === 'tijd') t.gebruikt = false; });
    start = undefined; eind = undefined; herkend.delete('tijd');
  }
  let wieUit = wie;
  if (soort === 'taak' && wie.length > 1) {
    // De zin herkent bij een taak één persoon: bij meer namen blijven ze in de titel.
    meld({ soort: 'taak-meer-personen', tekst: 'De namen blijven in de titel. Wie het oppakt, kies je bij de taak.' });
    tokens.forEach((t, i) => {
      if (vakIdx.includes(i)) return;   // "voor <vakantie>" blijft herkend
      if (taakHerhaling && t.gebruikt && t.van !== 'wie') return;   // de "en" tussen de weekdagen
      if (geleerdIdx.has(i) || leden.some(x => x.k === t.w) || ((t.w === 'met' || t.w === 'voor' || t.w === 'en') && t.gebruikt)) t.gebruikt = false;
    });
    wieUit = []; herkend.delete('wie');
  }
  if (soort === 'boodschap') { wieUit = []; herkend.delete('wie'); }
  if ((soort === 'afspraak' || taakHerhaling) && vakIdx.length) {
    // Een afspraak koppelen aan een vakantie kan nog niet (V2, privacy), een herhalende taak ook niet: de woorden blijven in de titel.
    for (const i of vakIdx) tokens[i].gebruikt = false;
    vakantie = null; vakantieKeuze = []; herkend.delete('vakantie');
    const zonderTwijfel = meldingen.filter(m => m.soort !== 'vakantie-twijfel');
    meldingen.splice(0, meldingen.length, ...zonderTwijfel);
    meld({ soort: 'vakantie-afspraak', tekst: soort === 'taak' ? 'Een herhalende taak hoort niet bij een vakantie: de vakantie blijft in de titel.' : 'Een afspraak koppelen aan een vakantie kan nog niet: de vakantie blijft in de titel.' });
  }
  if (soort === 'afspraak' && !datum) { datum = ctx.standaard?.datum ?? ctx.vandaag; aangenomen.push('datum'); }
  if (soort === 'taak' && !datum && ctx.standaard?.datum) { datum = ctx.standaard.datum; aangenomen.push('datum'); }

  const titel = titelVan(uit);
  const inTitel = new Set(titelWoorden);
  const onderdeelPerWoord = tokens.map((t, i): Onderdeel | null => {
    if (inTitel.has(i)) return null;
    const o = uit.has(i) ? (metPlek.has(i) ? 'plek' : 'soortwoord') : t.gebruikt ? t.van : undefined;
    // Wat de kaart niet gebruikt, telt niet: privé buiten een afspraak, een ritme dat nog niet kan ("om de week").
    return o && herkend.has(o) && (o !== 'prive' || prive) && (o !== 'herhaling' || !!herhaling) ? o : null;
  });
  const boodschappen = soort === 'boodschap' ? splitsBoodschappen(titel) : [];
  if (soort === 'boodschap' ? !boodschappen.length : !titel) meld({ soort: 'geen-titel', tekst: 'Wat wil je regelen?' });

  return {
    soort, titel, datum, start, eind, wie: wieUit, plek, herhaling, taakHerhaling, prive, boodschappen,
    herkend: [...herkend], aangenomen, meldingen, suggesties, vakantie, vakantieKeuze, vakantieSuggestie, boodschappenklus, ritmeKanNiet, sleutel, geleerd: !opties.soort && !!eerder,
    onderdeelPerWoord,
  };
}

/** Vandaag als ISO-datum, voor wie geen ctx heeft (alleen voor tests en de demo-klok). */
export const datumVan = naarDatum;
