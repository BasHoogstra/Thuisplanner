// Lokale Supabase-modus: de levenscyclus van inloggen en synchroniseren, centraal en buiten React.
//
// Waarom buiten React: de sync-module houdt een kanaal, timers en onbevestigde opdrachten bij. Een
// onderdeel dat unmount (een ander scherm, React StrictMode die twee keer mount, een venster dat sluit)
// mag die niet stoppen of wissen. Daarom bestaat er per pagina precies één Sessie; React leest mee via
// useSyncExternalStore (zie useSessie). Alleen uitloggen of een ander account stopt de synchronisatie.
// Onbevestigde opdrachten blijven daarbij bewaard, tenzij de gebruiker bij uitloggen kiest om ze van dit toestel te
// wissen (besluit P2; zie docs/thuisplanner-app.md §6). Een verlopen sessie of een herstart wist nooit iets (P4).
import { getelderFetch } from '../onderweg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { maakSync, onbevestigdOpToestel, wisOnbevestigdOpToestel, type Sync, type Toestand } from '../../../../sync/thuisplanner-sync.js';
import { foutTekst, TOEGANG_TEKSTEN } from '../foutcodes';
import { bewaarAanvraagVooraf, bewaarToestel, controleerBijServer, leesToestel, vergeetAanvraag, vergeetToestellen } from './code';
import { isOnlineOmgeving, onlineFouten, type OnlineOmgeving } from '../omgeving';
import { vergeetCaches as vergeetVoorkeuren } from '../voorkeuren';
import { vergeetUiterlijk } from '../uiterlijk';
import { vergeetPlus } from '../plus';
import { vergeetRecent } from '../zoeken';
import { serverApi } from '../meldingen/api';
import { afmeldenToestel } from '../meldingen/afmelden';
import { browserToestel } from '../meldingen/toestel';
import { bewaardeSessie, noteer, veiligeCode, vraagBlijvendeOpslag, type Gebeurtenis } from '../sessielogboek';

export { foutTekst };

export interface DemoAccount { naam: string; email: string }

export interface LokaleConfig {
  /**
   * lokaal: dit toestel of het eigen netwerk; staging, beta, productie: precies één online project van die omgeving
   * (zie ../omgeving.ts).
   */
  omgeving: 'lokaal' | OnlineOmgeving;
  url: string;
  anonKey: string;
  /** Fictieve accounts om mee in te loggen (alleen lokaal). */
  accounts: DemoAccount[];
  /** Het lokale wachtwoord van die fictieve accounts (alleen lokaal; nooit een echt wachtwoord). */
  wachtwoord?: string;
  /** De sitekey van Cloudflare Turnstile (alleen online; lokaal staat de captcha uit). */
  turnstile?: string;
  /**
   * Mijn spullen & Documenten aan (VITE_SPULLEN=aan in de build). Alleen met migratie 29 in de database: zonder die
   * schakelaar vraagt de app precies wat ze daarvoor vroeg. Zo is de functie ook weer uit te zetten zonder de database.
   */
  spullen?: boolean;
  /**
   * Plannen aan (VITE_PLANNEN=aan in de build; besluit 18). Alleen met migratie 20261111120000 in de database: zonder die
   * schakelaar vraagt de app precies wat ze daarvoor vroeg, en is Plannen online niet zichtbaar.
   */
  plannen?: boolean;
  /**
   * Persoonlijke instellingen aan (VITE_VOORKEUREN=aan in de build; besluit 20). Alleen met migratie 20261124120000 in de
   * database: zonder die schakelaar is er online geen instellingenscherm en geldt overal de standaard.
   */
  voorkeuren?: boolean;
  /**
   * Pushmeldingen aan (VITE_MELDINGEN=aan in de build; pushmeldingen fase 1, contract §7). Alleen samen met de
   * voorkeuren en met de meldingenmigratie in de database: zonder die schakelaar is er geen rij "Meldingen".
   */
  meldingen?: boolean;
  /**
   * Herhalende taken aan (VITE_HERHAALTAKEN=aan in de build; besluit 15). Alleen met migratie 20261220120000 in de database:
   * zonder die schakelaar vraagt de app precies wat ze daarvoor vroeg, en is er nergens iets over herhalende taken.
   */
  herhaaltaken?: boolean;
  /**
   * Sessiediagnose aan (VITE_SESSIEDIAGNOSE=aan in de build; P1 sessiebehoud iPhone): een logboek op dit toestel van
   * start, herstel, vernieuwen en afmelden (src/lib/sessielogboek.ts), zichtbaar onder Meer. Nooit tokens of adressen.
   */
  sessiediagnose?: boolean;
}

// Alleen een Supabase op dit toestel of in het eigen netwerk (voor de test met twee telefoons). Nooit een
// online project: dat weigert de app al bij het opstarten.
const PRIVE_NET = /^(127\.\d+\.\d+\.\d+|localhost|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

export function isLokaalAdres(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === 'http:' || u.protocol === 'https:') && PRIVE_NET.test(u.hostname);
  } catch {
    return false;
  }
}

/** De lokale configuratie uit de bouwomgeving (scripts/lokaal.mjs zet die), of null voor de demo-modus. */
export function lokaleConfig(env: Record<string, string | undefined> = import.meta.env): LokaleConfig | null {
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  if (!isLokaalAdres(url)) throw new Error('Weigering: de app praat alleen met een lokale Supabase (dit toestel of het eigen netwerk).');
  let accounts: DemoAccount[] = [];
  try { accounts = JSON.parse(env.VITE_DEMO_ACCOUNTS || '[]'); } catch { accounts = []; }
  return { omgeving: 'lokaal', url, anonKey, accounts, wachtwoord: env.VITE_DEMO_WACHTWOORD || undefined, ...(env.VITE_HERHAALTAKEN === 'aan' ? { herhaaltaken: true } : {}), spullen: env.VITE_SPULLEN === 'aan', plannen: env.VITE_PLANNEN === 'aan', voorkeuren: env.VITE_VOORKEUREN === 'aan', meldingen: env.VITE_MELDINGEN === 'aan', sessiediagnose: env.VITE_SESSIEDIAGNOSE === 'aan' };
}

const WEIGERING: Record<OnlineOmgeving, string> = { staging: 'Weigering (testomgeving)', beta: 'Weigering (bèta)', productie: 'Weigering (productie)' };

/**
 * De configuratie van deze build: null = demo, anders lokaal of online. Online (staging, beta, productie) alleen met
 * VITE_OMGEVING (dat zet `npm run build:staging|beta|productie`, vast in de bundel) en precies één online project;
 * zonder die markering blijft elke online URL geweigerd, zoals altijd. Nooit stil terugvallen op de demo: een online
 * build zonder (geldige) configuratie geeft een fout (N4).
 */
export function appConfig(env: Record<string, string | undefined> = import.meta.env): LokaleConfig | null {
  const omgeving = env.VITE_OMGEVING;
  if (isOnlineOmgeving(omgeving)) {
    const fouten = onlineFouten(env, omgeving);
    if (fouten.length) throw new Error(WEIGERING[omgeving] + ': ' + fouten[0]);
    return { omgeving, url: env.VITE_SUPABASE_URL as string, anonKey: env.VITE_SUPABASE_ANON_KEY as string, accounts: [],
      turnstile: env.VITE_TURNSTILE_SITEKEY || undefined, ...(env.VITE_HERHAALTAKEN === 'aan' ? { herhaaltaken: true } : {}), spullen: env.VITE_SPULLEN === 'aan', plannen: env.VITE_PLANNEN === 'aan', voorkeuren: env.VITE_VOORKEUREN === 'aan', meldingen: env.VITE_MELDINGEN === 'aan', sessiediagnose: env.VITE_SESSIEDIAGNOSE === 'aan' };
  }
  if (omgeving && omgeving !== 'lokaal') throw new Error('Weigering: onbekende omgeving ' + omgeving + '.');
  return lokaleConfig(env);
}

/**
 * Hoe de Supabase-client de inlogsessie bewaart. Online (staging, bèta, productie; een eigen telefoon): in
 * localStorage, zodat je ingelogd blijft als je de app of het tabblad sluit; uitloggen wist hem. Lokaal: per tabblad (sessionStorage), zodat je op
 * één computer twee fictieve accounts naast elkaar kunt testen. Nooit een sessie uit de URL overnemen: de app
 * heeft geen inloglinks, dus een token in de URL is altijd verdacht.
 */
export function authOpties(config: Pick<LokaleConfig, 'omgeving'>) {
  return {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: config.omgeving !== 'lokaal' ? duurzameOpslag() : sessieOpslag(),
    storageKey: 'thuisplanner-auth',
  };
}

/**
 * verbinding: er is een opgeslagen inlogsessie, maar het netwerk is weg (of de server tijdelijk niet bereikbaar). Dan
 * nooit uitloggen: de app wacht en probeert het opnieuw. onderhoud: de noodstop van de beheerder staat aan.
 */
export type Fase = 'start' | 'uitgelogd' | 'bezig' | 'actief' | 'geen-huishouden' | 'verbinding' | 'onderhoud';

/** owner = eigenaar (maakte het huishouden), admin = beheerder, member = lid. Zie docs/thuisplanner-onboarding.md. */
export type Rol = 'owner' | 'admin' | 'member';
export interface Lidmaatschap { id: string; naam: string; rol: Rol }

/**
 * Een open uitnodiging voor het bevestigde e-mailadres van dit account (my_invites, KG-5H deel 1b). Zonder adres,
 * token of huishoud-id: alleen wat je nodig hebt om te beslissen.
 */
export interface UitnodigingVoorMij {
  id: string;
  huishouden: string;
  /** De naam van wie uitnodigde, in dat huishouden. */
  doorWie: string | null;
  /** Het bestaande profiel waaraan je gekoppeld wordt, of null (dan ontstaat een nieuw lid met jouw naam). */
  profiel: string | null;
  rol: 'admin' | 'member';
  geldigTot: string;
}

export interface Momentopname {
  fase: Fase;
  fout: string | null;
  account: { id: string; email: string } | null;
  huishouden: Lidmaatschap | null;
  /** Alle huishoudens van dit account (actieve lidmaatschappen). */
  huishoudens: Lidmaatschap[];
  /** Open uitnodigingen voor het bevestigde e-mailadres van dit account. */
  uitnodigingen: UitnodigingVoorMij[];
  /** Mag dit account een eigen huishouden aanmaken (testpoort G1)? null = onbekend. De database beslist. */
  magHuishouden: boolean | null;
  /** Een lopende adreswijziging: het nieuwe adres (beide adressen moeten met een code bevestigen). */
  adreswijziging: { nieuw: string } | null;
  toestand: Toestand | null;
}

/** Uitkomst van een beheeractie: gelukt, of een melding in gewone taal. */
export type Uitkomst<T = undefined> = { ok: true; waarde: T } | { ok: false; fout: string; code?: string };

const mislukt = (fout: { code?: string; message?: string } | null | undefined) =>
  ({ ok: false as const, fout: foutTekst(fout), ...(fout?.code ? { code: fout.code } : {}) });

const LEEG: Momentopname = { fase: 'start', fout: null, account: null, huishouden: null, huishoudens: [], uitnodigingen: [],
  magHuishouden: null, adreswijziging: null, toestand: null };

/** Een fout van supabase-js zonder antwoord van de server (geen netwerk, time-out): nooit een reden om uit te loggen. */
export const isNetwerkfout = (e: unknown) => {
  const f = e as { name?: string; status?: number } | null;
  return !!f && (f.name === 'AuthRetryableFetchError' || f.status === 0);
};

/**
 * Een databaseaanroep zonder bruikbaar antwoord: geen netwerk, een time-out of een storing van de server. Dan weten we
 * niets over het account (dus ook niet dat er geen huishouden is). postgrest-js zet de status op het antwoord, niet op de
 * fout. Een echte weigering (4xx met een code) is wel een antwoord.
 */
type Antwoord = { data: unknown; error: { code?: string; message?: string } | null; status?: number };
const zonderAntwoord = (r: { error: unknown; status?: number }) =>
  !!r.error && (isNetwerkfout(r.error) || r.status === 0 || r.status === 408 || r.status === 429 || (r.status ?? 0) >= 500);

// De Nederlandse meldingen van de codelaag (functions/stuur-code) komen ongewijzigd door; Engelse meldingen van Supabase
// Auth zelf niet: die worden een eigen tekst per situatie.
const EIGEN_MELDING = /^(Inloggen met een code|Er zijn net al|Versturen lukt nu niet|Deze actie is niet beschikbaar)/;
// De eigen limieten van Supabase Auth (status 429), elk met een eerlijke wachttijd. Eén algemene "wacht even" liet in de
// gezinsbèta niet zien dat de limiet een uur kon duren (de mailgrens van het hele project).
function limietMelding(e: { message?: string; code?: string }): string {
  const m = e.message ?? '';
  const seconden = /after (\d+) seconds?/i.exec(m);
  if (seconden) {
    const n = Number(seconden[1]);
    return n <= 1 ? 'Wacht een paar seconden voordat je een nieuwe code aanvraagt.' : `Wacht nog ${n} seconden voordat je een nieuwe code aanvraagt.`;
  }
  if (/email rate limit/i.test(m) || e.code === 'over_email_send_rate_limit') {
    return 'Er zijn het afgelopen uur te veel codes verstuurd. Probeer het later opnieuw (uiterlijk over een uur).';
  }
  if (e.code === 'over_request_rate_limit' || /request rate limit/i.test(m)) {
    return 'Er zijn net te veel aanvragen gedaan. Probeer het over een paar minuten opnieuw.';
  }
  return 'Wacht even voordat je een nieuwe code aanvraagt.';
}
function aanvraagFout(e: { status?: number; message?: string; code?: string; name?: string }): string {
  if (e.message && EIGEN_MELDING.test(e.message)) return e.message;
  // Een storing aan onze kant (5xx) is geen probleem met het internet van de gebruiker; auth-js noemt beide "retryable".
  if ((e.status ?? 0) >= 500) return 'Versturen lukt nu niet. Probeer het over een paar minuten opnieuw.';
  if (isNetwerkfout(e)) return 'Geen verbinding. Controleer je internet en probeer het opnieuw.';
  if (e.status === 429) return limietMelding(e);
  if (e.code === 'captcha_failed') return 'Bevestig eerst dat je geen robot bent, en probeer het dan opnieuw.';
  return 'Een code aanvragen lukte nu niet. Controleer het adres en probeer het opnieuw.';
}

interface UitnodigingRij { id: string; household_name: string; invited_by: string | null; member_name: string | null; role: 'admin' | 'member'; expires_at: string }
const naarUitnodiging = (r: UitnodigingRij): UitnodigingVoorMij =>
  ({ id: r.id, huishouden: r.household_name, doorWie: r.invited_by, profiel: r.member_name, rol: r.role, geldigTot: r.expires_at });

// De laatst gekozen huishouden per account (alleen het id; geen inhoud).
const keuzeSleutel = (account: string) => 'thuisplanner-huishouden:' + account;
function leesKeuze(account: string): string | null {
  try { return window.localStorage.getItem(keuzeSleutel(account)); } catch { return null; }
}
function bewaarKeuze(account: string, huishouden: string) {
  try { window.localStorage.setItem(keuzeSleutel(account), huishouden); } catch { /* geen opslag: volgende keer het eerste */ }
}

// Opslag voor onbevestigde opdrachten (zie de sync-module). Weigert de browser opslag, dan null: de module
// meldt dat dan zelf (toestand.opslagDuurzaam = false).
function veiligeOpslag(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}
// De inlogsessie per tabblad (sessionStorage): zo kun je op één computer in twee tabbladen met twee
// verschillende fictieve accounts werken. Op een telefoon is dat één tabblad.
function sessieOpslag(): Storage | undefined {
  try { return window.sessionStorage; } catch { return undefined; }
}
function duurzameOpslag(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export interface Fabrieken {
  maakClient?: (url: string, key: string) => SupabaseClient;
  maakSync?: typeof maakSync;
}

export class Sessie {
  readonly client: SupabaseClient;
  private sync: Sync | null = null;
  private snap: Momentopname = LEEG;
  private readonly luisteraars = new Set<() => void>();
  private readonly maakSyncFn: typeof maakSync;
  private herstelBezig: Promise<void> | null = null;
  /**
   * Generatie: elke herstel-, inlog- of uitlogactie begint een nieuwe. Een antwoord dat binnenkomt nadat er
   * een nieuwere actie begon (bijvoorbeeld een trage inlog na uitloggen), verandert niets meer: geen fase,
   * geen account, geen sync.
   */
  private generatie = 0;
  /**
   * De Supabase-client heeft één inlogsessie. Aanroepen die die sessie veranderen (getSession, inloggen,
   * uitloggen) lopen daarom na elkaar, in de volgorde waarin ze gevraagd zijn: een trage inlog die pas na
   * "uitloggen" terugkomt, wordt daarna alsnog door dat uitloggen opgeruimd, en bij snel wisselen van
   * account houdt de client de sessie van het laatst gekozen account.
   */
  private authRij: Promise<unknown> = Promise.resolve();

  constructor(readonly config: LokaleConfig, f: Fabrieken = {}) {
    this.client = (f.maakClient ?? ((url, key) => createClient(url, key, {
      auth: authOpties(config),
      global: { fetch: getelderFetch },   // telt wijzigingen die onderweg zijn (lib/onderweg.ts)
    })))(config.url, config.anonKey);
    this.maakSyncFn = f.maakSync ?? maakSync;
    if (config.sessiediagnose) this.volgVoorDiagnose();
  }

  /** Sessiediagnose: een regel in het logboek op dit toestel (alleen met VITE_SESSIEDIAGNOSE=aan). */
  private log(g: Gebeurtenis) { if (this.config.sessiediagnose) void noteer(g); }
  /** Een afmelding die de app zelf doet (uitloggen of de toegangspoort); anders is SIGNED_OUT van Supabase zelf. */
  private eigenAfmelding = 0;
  private volgVoorDiagnose() {
    try {
      // Alleen noteren: in deze callback nooit een andere auth-aanroep (die zou op de lock van supabase-js wachten).
      this.client.auth.onAuthStateChange?.(gebeurtenis => {
        if (gebeurtenis === 'TOKEN_REFRESHED') this.log({ soort: 'vernieuwd' });
        else if (gebeurtenis === 'SIGNED_OUT' && this.eigenAfmelding === 0) this.log({ soort: 'afgemeld', reden: 'supabase' });
      });
      globalThis.document?.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.log({ soort: 'zichtbaar' });
      });
    } catch { /* diagnose mag de app nooit hinderen */ }
  }
  /** Een eigen afmelding: SIGNED_OUT die daarbij hoort, telt niet als "door Supabase". */
  private async eigenSignOut<T>(f: () => Promise<T>): Promise<T> {
    this.eigenAfmelding++;
    try { return await f(); } finally { this.eigenAfmelding--; }
  }

  /**
   * Afmelden bij Supabase. Geeft die een fout (geen netwerk, storing), dan is de sessie op dit toestel toch weg: anders
   * was je na herladen weer ingelogd. true = de server heeft het ook verwerkt.
   */
  private afmeldenBijServer(scope: 'local' | 'global'): Promise<boolean> {
    return this.inRij(() => this.eigenSignOut(async () => {
      let gelukt = false;
      try { gelukt = !(await this.client.auth.signOut({ scope }))?.error; } catch { /* mislukt: hieronder zelf opruimen */ }
      if (!gelukt) try { authOpties(this.config).storage?.removeItem('thuisplanner-auth'); } catch { /* geen opslag */ }
      return gelukt;
    }));
  }

  /** Wat van een account op dit toestel staat en na afmelden weg moet (besluit 20): voorkeuren, uiterlijk, zoeken, plus. */
  private vergeetToestelresten() {
    vergeetVoorkeuren();
    vergeetUiterlijk();
    vergeetRecent();
    vergeetPlus();
  }

  abonneer = (f: () => void) => { this.luisteraars.add(f); return () => { this.luisteraars.delete(f); }; };
  momentopname = () => this.snap;
  /** De acties van de sync-module (alleen als er een actieve sessie is). */
  get acties() { return this.sync?.acties ?? null; }

  /** Hoeveel opdrachten van dit account op dit toestel nog niet door de server zijn bevestigd (alle huishoudens; P2). */
  onbevestigdAantal(): number {
    return onbevestigdOpToestel({ opslag: veiligeOpslag(), gebruiker: this.snap.account?.id ?? null });
  }

  /** Eerst laten nakijken (P2): opnieuw ophalen, zodat wat de server al heeft, bevestigd wordt. */
  async nakijken(): Promise<void> {
    await this.sync?.vernieuw();
  }

  /** Alleen na de keuze "wissen" bij uitloggen (P2): alle onbevestigde opdrachten van dit account van dit toestel. */
  private wisOnbevestigd(): void {
    wisOnbevestigdOpToestel({ opslag: veiligeOpslag(), gebruiker: this.snap.account?.id ?? null });
  }
  get syncObject() { return this.sync; }

  private zet(delta: Partial<Momentopname>) {
    this.snap = { ...this.snap, ...delta };
    for (const f of this.luisteraars) f();
  }

  private inRij<T>(f: () => Promise<T>): Promise<T> {
    const p = this.authRij.then(f, f);
    this.authRij = p.catch(() => undefined);
    return p;
  }

  private actueel = (g: number) => g === this.generatie;

  /**
   * Stopt de huidige sync (als die er is); onbevestigde opdrachten blijven bewaard. De sync verstuurt vanaf
   * het aanroepen van stop() niets meer; alleen het afmelden van het Realtime-kanaal kan nog duren of mislukken.
   * Daar wacht geen auth-handeling op, en een fout daarbij blokkeert niets.
   */
  private async stopSync() {
    const sync = this.sync;
    this.sync = null;
    if (!sync) return;
    try { await sync.stop(); } catch { /* kanaal niet netjes afgemeld; de sync is wel gestopt */ }
  }

  /** Bij het laden van de pagina: is er in dit tabblad al iemand ingelogd? */
  // Eén keer per pagina, ook als React het effect twee keer uitvoert (StrictMode).
  herstel(): Promise<void> {
    this.herstelBezig ??= (async () => {
      if (this.snap.fase !== 'start') return;
      const g = ++this.generatie;
      if (this.config.sessiediagnose) this.log({ soort: 'start', ...bewaardeSessie(this.bewaardeSessieRuw()) });
      const { data, error } = await this.inRij(() => this.client.auth.getSession());
      if (!this.actueel(g)) return;
      this.log(data.session ? { soort: 'herstel', uitkomst: 'sessie' }
        : isNetwerkfout(error) ? { soort: 'herstel', uitkomst: 'netwerkfout', foutcode: veiligeCode(error) }
          : error ? { soort: 'herstel', uitkomst: 'geweigerd', foutcode: veiligeCode(error) }
            : { soort: 'herstel', uitkomst: 'geen' });
      if (data.session) await this.begin(g, data.session.user.id, data.session.user.email ?? '');
      // Geen netwerk, maar wel een opgeslagen inlogsessie: niet uitloggen, maar wachten en opnieuw proberen.
      else if (isNetwerkfout(error) && this.heeftOpgeslagenSessie()) this.wachtOpVerbinding(g);
      else this.zet({ fase: 'uitgelogd' });
    })();
    return this.herstelBezig;
  }

  private heeftOpgeslagenSessie(): boolean {
    return !!this.bewaardeSessieRuw();
  }
  private bewaardeSessieRuw(): string | null {
    try { return authOpties(this.config).storage?.getItem('thuisplanner-auth') ?? null; } catch { return null; }
  }

  private verbindingsklok: ReturnType<typeof setTimeout> | null = null;
  /**
   * Opnieuw proberen na een netwerkstoring: elke 5 seconden, en direct bij opnieuwVerbinden (de knop, of "online" van
   * de browser). supabase-js houdt na een mislukte vernieuwing 60 seconden een afkoelperiode aan (lokaal gemeten); ook
   * dan blijft de app in deze fase en wordt niemand uitgelogd.
   */
  private wachtOpVerbinding(g: number) {
    this.zet({ fase: 'verbinding', fout: null });
    if (this.verbindingsklok) clearTimeout(this.verbindingsklok);
    this.verbindingsklok = setTimeout(() => { if (this.actueel(g)) void this.opnieuwVerbinden(); }, 5000);
  }

  async opnieuwVerbinden(): Promise<void> {
    if (this.snap.fase !== 'verbinding' && this.snap.fase !== 'onderhoud') return;
    if (this.verbindingsklok) { clearTimeout(this.verbindingsklok); this.verbindingsklok = null; }
    this.herstelBezig = null;
    this.snap = { ...this.snap, fase: 'start' };
    await this.herstel();
  }

  async inloggen(email: string, wachtwoord: string): Promise<void> {
    const g = ++this.generatie;
    this.zet({ ...LEEG, fase: 'bezig' });
    // Een vorige sync stopt meteen (verstuurt niets meer); op het afmelden van zijn kanaal wacht de inlog niet.
    // De inlog gaat direct de auth-rij in, in de volgorde waarin hij gevraagd is.
    void this.stopSync();
    const { data, error } = await this.inRij(() => this.client.auth.signInWithPassword({ email, password: wachtwoord }));
    if (!this.actueel(g)) return;   // intussen uitgelogd of een ander account gekozen: die actie ruimt op
    if (error || !data.user) {
      this.zet({ fase: 'uitgelogd', fout: this.config.omgeving !== 'lokaal'
        ? 'Inloggen lukte niet. Klopt je e-mailadres en wachtwoord?'
        : 'Inloggen lukte niet. Klopt het wachtwoord, en staat de lokale database klaar?' });
      return;
    }
    await this.begin(g, data.user.id, data.user.email ?? email);
  }

  private async begin(g: number, id: string, email: string) {
    this.zet({ fase: 'bezig', fout: null, account: { id, email } });
    const [toegang, lid, uitnodigingen] = await Promise.all([
      this.client.rpc('mijn_toegang'), this.client.rpc('my_memberships'), this.haalUitnodigingen()]);
    if (!this.actueel(g)) return;
    // De toegangspoort (database): alleen een code-sessie die nog bestaat. Dit is alleen de uitleg; de database weigert zelf.
    const stand = typeof toegang.data === 'string' ? toegang.data : null;
    if (stand === 'code-nodig' || stand === 'sessie-ingetrokken') {
      void this.stopSync();
      this.log({ soort: 'afgemeld', reden: stand === 'code-nodig' ? 'TPA01' : 'TPA02' });
      this.vergeetToestelresten();
      await this.afmeldenBijServer('local');
      if (this.actueel(g)) this.zet({ ...LEEG, fase: 'uitgelogd', fout: TOEGANG_TEKSTEN[stand === 'code-nodig' ? 'TPA01' : 'TPA02'] });
      return;
    }
    if (stand === 'onderhoud') { void this.stopSync(); this.zet({ fase: 'onderhoud', fout: TOEGANG_TEKSTEN.TPA03, toestand: null }); return; }
    // Zonder antwoord is "geen huishouden" een gok: een bestaand gezin zou het welkomstscherm zien. Wachten en opnieuw.
    if (lid.error) { void this.stopSync(); this.wachtOpVerbinding(g); return; }
    const rijen = (lid.data as { household_id: string; role?: string }[] | null) ?? [];
    if (rijen.length === 0) {
      void this.stopSync();
      // Leeg kan ook door onderhoud of een ingetrokken sessie komen; dat vertelt alleen mijn_toegang.
      if (zonderAntwoord(toegang)) { this.wachtOpVerbinding(g); return; }
      const mag = await this.client.rpc('mag_huishouden_maken');
      if (!this.actueel(g)) return;
      if (zonderAntwoord(mag)) { this.wachtOpVerbinding(g); return; }
      this.zet({ fase: 'geen-huishouden', huishouden: null, huishoudens: [], uitnodigingen, toestand: null,
        magHuishouden: typeof mag.data === 'boolean' ? mag.data : null });
      return;
    }
    // De keuze: het laatst gekozen huishouden van dit account, anders het eerste.
    const voorkeur = leesKeuze(id);
    const eerste = rijen.find(r => r.household_id === voorkeur) ?? rijen[0];
    const h = await this.client.from('households').select('name').eq('id', eerste.household_id).maybeSingle();
    if (!this.actueel(g)) return;
    const naam = (h.data as { name?: string } | null)?.name ?? 'Huishouden';
    // Meer huishoudens: de namen voor het wisselen (alleen de eigen huishoudens; RLS).
    let huishoudens: Lidmaatschap[] = [{ id: eerste.household_id, naam, rol: (eerste.role ?? 'member') as Rol }];
    if (rijen.length > 1) {
      const alle = await this.client.from('households').select('id, name').in('id', rijen.map(r => r.household_id));
      if (!this.actueel(g)) return;
      const namen = new Map(((alle.data as { id: string; name: string }[] | null) ?? []).map(x => [x.id, x.name]));
      huishoudens = rijen.map(r => ({ id: r.household_id, naam: namen.get(r.household_id) ?? 'Huishouden', rol: (r.role ?? 'member') as Rol }))
        .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
    }
    // Eén sync per sessie. Een vorige (ander account of huishouden) stopt eerst; niet wachten op zijn kanaal.
    void this.stopSync();
    const sync = this.maakSyncFn({
      supabase: this.client,
      huishoudenId: eerste.household_id,
      opslag: veiligeOpslag(),
      opWijziging: toestand => {
        if (this.sync !== sync) return;
        this.zet({ toestand });
        if (toestand.status === 'geen-toegang') void this.waaromGeenToegang(sync);
      },
      spullen: !!this.config.spullen,
      plannen: !!this.config.plannen,
      ...(this.config.herhaaltaken ? { herhaaltaken: true } : {}),
    });
    this.sync = sync;
    this.zet({ fase: 'actief', huishouden: { id: eerste.household_id, naam, rol: (eerste.role ?? 'member') as Rol }, huishoudens, uitnodigingen, toestand: sync.toestand });
    // Starten loopt verder op de achtergrond; uitloggen tijdens het starten stopt deze sync (this.sync).
    await sync.start();
  }

  /**
   * De sync ziet alleen dat het huishouden weg is. Bij onderhoud of een ingetrokken sessie geeft de database ook niets
   * terug; dan is "geen toegang tot dit huishouden" onjuist en moet het juiste scherm verschijnen.
   */
  private async waaromGeenToegang(sync: Sync): Promise<void> {
    const { data } = await this.client.rpc('mijn_toegang');
    if (this.sync === sync && (data === 'onderhoud' || data === 'sessie-ingetrokken' || data === 'code-nodig')) await this.opnieuw();
  }

  /** Open uitnodigingen voor dit account; bij een fout (geen verbinding) een lege lijst: er verschijnt dan niets. */
  private async haalUitnodigingen(): Promise<UitnodigingVoorMij[]> {
    const r = await this.client.rpc('my_invites');
    return r.error ? [] : ((r.data as UitnodigingRij[] | null) ?? []).map(naarUitnodiging);
  }

  /** De lijst met uitnodigingen opnieuw ophalen (bij terugkeer naar de app). Verandert verder niets. */
  async verversUitnodigingen(): Promise<void> {
    if (!this.snap.account) return;
    const g = this.generatie;
    const uitnodigingen = await this.haalUitnodigingen();
    if (this.actueel(g) && this.snap.account) this.zet({ uitnodigingen });
  }

  /**
   * Een code aanvragen (inloggen en aanmelden zijn één route). Altijd shouldCreateUser: true, zodat een nieuw en een
   * bestaand adres precies hetzelfde antwoord krijgen (geen adresverraad).
   */
  async vraagCode(email: string, captchaToken?: string | null): Promise<Uitkomst> {
    const adres = email.trim().toLowerCase();
    // M1: vóór het versturen bewaren (zie bewaarAanvraagVooraf); bij een fout of uitzondering de vorige stand terug.
    const terug = bewaarAanvraagVooraf(adres);
    const r = await this.inRij(() => this.client.auth.signInWithOtp({ email: adres,
      options: { shouldCreateUser: true, ...(captchaToken ? { captchaToken } : {}) } }))
      .catch((e: unknown) => { terug(); throw e; });
    if (r.error) { terug(); return { ok: false, fout: aanvraagFout(r.error), ...(r.error.status === 429 ? { code: 'TE_VAAK' } : {}) }; }
    return { ok: true, waarde: undefined };
  }

  /** De zes cijfers controleren (codelaag K1) en inloggen; Supabase geeft de sessie uit. */
  async controleerCode(email: string, code: string, captchaToken?: string | null): Promise<Uitkomst> {
    const adres = email.trim().toLowerCase();
    // De generatie begint vóór de controle bij de server (herstelronde review): een antwoord dat pas binnenkomt na
    // uitloggen of na een nieuwere inlogactie, verandert niets meer (geen verifyOtp, geen sessie, geen toestel-token).
    const g = ++this.generatie;
    const c = await controleerBijServer(this.config.url, this.config.anonKey, { email: adres, code, toestel: leesToestel(adres), captchaToken });
    if (!this.actueel(g)) return { ok: true, waarde: undefined };
    if (!c.ok) return { ok: false, fout: c.fout, code: c.code };
    // Een code van een adreswijziging (misschien van een ander account) bevestigt hier nooit iets.
    if (c.type === 'email_change') return { ok: false, fout: 'Deze code hoort bij een adreswijziging. Vraag een nieuwe code aan om in te loggen.', code: 'TPK01' };
    bewaarToestel(adres, c.toestel);
    void this.stopSync();
    const v = await this.inRij(() => this.client.auth.verifyOtp({ token_hash: c.tokenHash, type: c.type }));
    if (!this.actueel(g)) return { ok: true, waarde: undefined };
    if (v.error || !v.data.user) return { ok: false, fout: 'Inloggen lukte nu niet. Vraag een nieuwe code aan.', code: 'TPK04' };
    vergeetAanvraag();
    if (this.config.sessiediagnose) void vraagBlijvendeOpslag();
    await this.begin(g, v.data.user.id, v.data.user.email ?? adres);
    return { ok: true, waarde: undefined };
  }

  /** Het eigen profiel: de naam die Thuisplanner één keer vraagt en daarna voorstelt (D5). */
  async leesNaam(): Promise<string | null> {
    const account = this.snap.account;
    if (!account) return null;
    const r = await this.client.from('profiles').select('display_name').eq('user_id', account.id).maybeSingle();
    const n = (r.data as { display_name?: string } | null)?.display_name;
    return typeof n === 'string' && n.trim() ? n : null;
  }
  async bewaarNaam(naam: string): Promise<void> {
    const account = this.snap.account;
    const n = naam.trim();
    if (!account || !n || n.length > 80) return;
    await this.client.from('profiles').upsert({ user_id: account.id, display_name: n }, { onConflict: 'user_id' });
  }

  /** Het adres wijzigen: via de codelaag krijgen het oude én het nieuwe adres een eigen code. */
  async wijzigAdres(nieuw: string): Promise<Uitkomst> {
    const adres = nieuw.trim().toLowerCase();
    if (!this.snap.account) return { ok: false, fout: 'Log eerst in.' };
    if (adres === this.snap.account.email.toLowerCase()) return { ok: false, fout: 'Dit is al je e-mailadres.' };
    const r = await this.client.auth.updateUser({ email: adres });
    if (r.error) return { ok: false, fout: r.error.message && EIGEN_MELDING.test(r.error.message) ? r.error.message
      : 'Dit adres kan nu niet worden gebruikt. Controleer het en probeer het opnieuw.' };
    this.zet({ adreswijziging: { nieuw: adres } });
    return { ok: true, waarde: undefined };
  }

  /**
   * Eén van de twee codes van een adreswijziging bevestigen. Zijn beide bevestigd, dan is het adres gewijzigd: de andere
   * sessies en alle bekende toestellen gaan uit; alleen dit toestel blijft ingelogd.
   */
  async bevestigAdres(email: string, code: string, captchaToken?: string | null): Promise<Uitkomst<'gewijzigd' | 'nog-een'>> {
    // Na TPK06 (eerst een captcha) stuurt het scherm bij de volgende poging een vers Turnstile-token mee.
    const c = await controleerBijServer(this.config.url, this.config.anonKey, { email, code, captchaToken });
    if (!c.ok) return { ok: false, fout: c.fout, code: c.code };
    if (c.type !== 'email_change') return { ok: false, fout: 'Deze code hoort niet bij een adreswijziging.', code: 'TPK01' };
    const v = await this.inRij(() => this.client.auth.verifyOtp({ token_hash: c.tokenHash, type: 'email_change' }));
    if (v.error) return { ok: false, fout: 'Bevestigen lukte nu niet. Probeer het opnieuw.', code: 'TPK04' };
    const u = (await this.client.auth.getUser()).data.user;
    const doel = this.snap.adreswijziging?.nieuw;
    if (u?.email && doel && u.email.toLowerCase() === doel) {
      await this.client.rpc('mijn_toestellen_intrekken');
      vergeetToestellen();
      await this.inRij(() => this.client.auth.signOut({ scope: 'others' })).catch(() => undefined);
      this.zet({ account: { id: u.id, email: u.email }, adreswijziging: null });
      void this.verversUitnodigingen();
      return { ok: true, waarde: 'gewijzigd' };
    }
    return { ok: true, waarde: 'nog-een' };
  }

  /**
   * Pushmeldingen (ontwerp §6.6): vóór elk uitloggen dit toestel bij de server weg en het abonnement opgezegd, zolang
   * het account nog is aangemeld. Eén plek voor elke uitlogroute (ook het uitnodigings- en welkomstscherm; review
   * PR #98). Wacht hoogstens een paar seconden en gooit nooit.
   */
  private async meldingenAf(alleToestellen = false): Promise<void> {
    const account = this.snap.account?.id;
    if (!this.config.meldingen || !account) return;
    await afmeldenToestel({ api: serverApi(this.client), toestel: browserToestel(), account, alleToestellen });
  }

  /**
   * Uitloggen op alle toestellen: alle sessies (direct, ook nog geldige toegangstokens) en alle bekende toestellen uit.
   * Eerst de server, dan pas dit toestel: lukt het intrekken niet, dan blijf je ingelogd en zegt het scherm dat. Mislukt
   * daarna het afmelden, dan is alleen dit toestel zeker uitgelogd; ook dat staat er dan bij.
   */
  async uitloggenOveral({ wissen = false }: { wissen?: boolean } = {}): Promise<Uitkomst> {
    const mislukt = { ok: false as const, fout: 'Uitloggen op alle toestellen is niet gelukt. Controleer je verbinding en probeer het opnieuw.' };
    if (this.config.meldingen && this.snap.account) await this.meldingenAf(true);   // ook de andere pushtoestellen; zonder meldingen synchroon
    try { if ((await this.client.rpc('mijn_toestellen_intrekken')).error) return mislukt; } catch { return mislukt; }
    if (wissen) this.wisOnbevestigd();
    vergeetToestellen();
    this.vergeetToestelresten();
    const g = ++this.generatie;
    this.zet({ ...LEEG, fase: 'uitgelogd' });
    this.log({ soort: 'afgemeld', reden: 'gebruiker-overal' });
    const afmelding = this.afmeldenBijServer('global');
    void this.stopSync();
    const gelukt = await afmelding;
    const fout = gelukt ? null : 'Dit toestel is uitgelogd, maar je andere toestellen misschien nog niet. Log opnieuw in en kies nog eens "Uitloggen op alle toestellen".';
    if (this.actueel(g)) this.zet({ ...LEEG, fase: 'uitgelogd', fout });
    return fout ? { ok: false, fout } : { ok: true, waarde: undefined };
  }

  /** Opnieuw beginnen met het huidige account (na aanmaken, accepteren, wisselen of verlaten). */
  private async opnieuw(): Promise<void> {
    const account = this.snap.account;
    if (!account) return;
    const g = ++this.generatie;
    await this.begin(g, account.id, account.email);
  }

  /**
   * Staat er op de server een huishouden dat dit scherm nog niet kent (elders gemaakt, of van een vorige poging zonder
   * antwoord)? null = geen antwoord.
   */
  private async onbekendHuishouden(): Promise<boolean | null> {
    const r = await this.client.rpc('my_memberships');
    if (r.error) return null;
    return ((r.data as { household_id: string }[] | null) ?? []).some(x => !this.snap.huishoudens.some(h => h.id === x.household_id));
  }
  /** Nog hetzelfde account? Vlak vóór elke wijziging, want tijdens het wachten kan iemand wisselen van account. */
  private nogVan(account: string): boolean { return this.snap.account?.id === account; }
  /** Het huishouden van een gelukte stap openen. */
  private async open(account: string, id: string): Promise<Uitkomst<string>> {
    if (!this.nogVan(account)) return mislukt(null);   // intussen uitgelogd of een ander account
    bewaarKeuze(account, id);
    await this.opnieuw();
    return { ok: true, waarde: id };
  }
  /**
   * Accepteren mag na een weggevallen antwoord één keer vanzelf opnieuw: de server laat elke uitnodiging maar één keer toe.
   * Alleen zijn antwoord over déze uitnodiging telt als gelukt. "Al gebruikt" of "al lid" kan komen doordat de eerste
   * poging toch aankwam, maar dat is niet te bewijzen: de app haalt dan de huishoudens op en het scherm wijst de weg.
   */
  private async accepteer(account: string, stap: () => PromiseLike<Antwoord>): Promise<Uitkomst<string>> {
    let r = await stap();
    if (zonderAntwoord(r) && this.nogVan(account)) r = await stap();
    if (!this.nogVan(account)) return mislukt(null);   // intussen uitgelogd of een ander account
    if (!r.error && typeof r.data === 'string') return this.open(account, r.data);
    if (r.error?.code === 'TPU03' || r.error?.code === 'TPU07') await this.opnieuw();
    return mislukt(r.error);
  }

  /**
   * Het eerste (of een volgend) huishouden aanmaken. De database maakt de ingelogde gebruiker eigenaar
   * (create_household; hoogstens 10 eigen huishoudens). Daarna meteen dat huishouden openen.
   */
  async maakHuishouden(naam: string, eigenNaam: string): Promise<Uitkomst<string>> {
    const account = this.snap.account;
    if (!account) return { ok: false, fout: 'Log eerst in.' };
    // Alleen het antwoord op déze aanvraag telt als gelukt. Kent dit scherm een huishouden nog niet, dan maakt de app niets
    // aan (dat gaf een tweede huishouden) en haalt hij de echte stand op: wat er staat, gaat open met zijn eigen naam.
    const klaar = async () => { await this.opnieuw(); return { ok: false as const, fout: 'Je hebt al een huishouden. Dat staat voor je klaar.' }; };
    const onbekend = await this.onbekendHuishouden();
    if (onbekend === null || !this.nogVan(account.id)) return mislukt(null);   // geen verbinding of een ander account: niets doen
    if (onbekend) return klaar();
    const r: Antwoord = await this.client.rpc('create_household', { p_name: naam, p_display_name: eigenNaam });
    if (!r.error && typeof r.data === 'string') return this.open(account.id, r.data);
    if (zonderAntwoord(r) && this.nogVan(account.id) && await this.onbekendHuishouden() && this.nogVan(account.id)) return klaar();
    return mislukt(r.error);
  }

  /**
   * Een uitnodiging accepteren. Alle regels (eenmalig, verlopen, ingetrokken, maker nog bevoegd, al lid, het juiste
   * huishouden en profiel) dwingt accept_invite af; de app stuurt alleen het token en de eigen naam.
   */
  async accepteerUitnodiging(token: string, eigenNaam: string | null): Promise<Uitkomst<string>> {
    const account = this.snap.account;
    if (!account) return { ok: false, fout: 'Log eerst in.' };
    return this.accepteer(account.id, () => this.client.rpc('accept_invite', { p_token: token, p_display_name: eigenNaam || null }));
  }

  /**
   * Een uitnodiging uit "Uitnodigingen voor jou" accepteren (accept_invite_by_id). De database controleert dezelfde
   * regels als bij de link, en daarnaast dat de uitnodiging aan het bevestigde e-mailadres van dit account gekoppeld is.
   */
  async accepteerUitnodigingOpId(id: string, eigenNaam: string | null): Promise<Uitkomst<string>> {
    const account = this.snap.account;
    if (!account) return { ok: false, fout: 'Log eerst in.' };
    const uit = await this.accepteer(account.id, () => this.client.rpc('accept_invite_by_id', { p_invite: id, p_display_name: eigenNaam || null }));
    if (!uit.ok) void this.verversUitnodigingen();
    return uit;
  }

  /** Een uitnodiging voor jou weigeren (decline_invite): gesloten, het e-mailadres is direct weg. */
  async weigerUitnodiging(id: string): Promise<Uitkomst> {
    const r = await this.client.rpc('decline_invite', { p_invite: id });
    await this.verversUitnodigingen();
    return r.error ? mislukt(r.error) : { ok: true, waarde: undefined };
  }

  /** Naar een ander eigen huishouden (alleen een huishouden waarvan je actief lid bent). */
  async kiesHuishouden(id: string): Promise<void> {
    const account = this.snap.account;
    if (!account || !this.snap.huishoudens.some(h => h.id === id)) return;
    bewaarKeuze(account.id, id);
    await this.opnieuw();
  }

  /** Een huishouden verlaten (leave_household): het account wordt losgekoppeld, het lid en de inhoud blijven. */
  async verlaatHuishouden(id: string): Promise<Uitkomst> {
    const r = await this.client.rpc('leave_household', { p_household: id });
    if (r.error) return { ok: false, fout: foutTekst(r.error) };
    await this.opnieuw();
    return { ok: true, waarde: undefined };
  }

  /**
   * Uitloggen: synchronisatie stoppen (kanaal dicht, cache leeg) en de inlogsessie beëindigen. Het scherm
   * toont meteen "uitgelogd"; lopende inlog- of herstelacties tellen vanaf nu niet meer mee.
   * Onbevestigde opdrachten blijven bewaard, behalve met { wissen: true }: de keuze van de gebruiker na de waarschuwing
   * (P2). Het wissen gebeurt vóór het stoppen, zolang het account nog bekend is.
   */
  async uitloggen({ wissen = false }: { wissen?: boolean } = {}): Promise<void> {
    if (this.config.meldingen && this.snap.account) await this.meldingenAf();   // zonder meldingen: precies als voorheen (synchroon)
    if (wissen) this.wisOnbevestigd();
    this.vergeetToestelresten();
    const g = ++this.generatie;
    this.zet({ ...LEEG, fase: 'uitgelogd' });
    // Het afmelden direct in de auth-rij zetten, vóór het (mogelijk trage) stoppen van de sync. Anders kan een
    // nieuwe inlog dit uitloggen inhalen en wist het late signOut het token van die nieuwe gebruiker.
    this.log({ soort: 'afgemeld', reden: 'gebruiker' });
    const afmelding = this.afmeldenBijServer('local');
    void this.stopSync();   // de sync stopt meteen; op het afmelden van het kanaal wacht niets
    await afmelding;   // gooit nooit; ook zonder netwerk is de sessie daarna van dit toestel weg
    if (this.actueel(g)) this.zet({ ...LEEG, fase: 'uitgelogd' });
  }
}

// Precies één sessie per pagina (niet per onderdeel).
let enige: Sessie | null = null;
export function sessieVoor(config: LokaleConfig): Sessie {
  if (!enige || enige.config.url !== config.url) enige = new Sessie(config);
  return enige;
}

export function useSessie(sessie: Sessie): Momentopname {
  return useSyncExternalStore(sessie.abonneer, sessie.momentopname, sessie.momentopname);
}
