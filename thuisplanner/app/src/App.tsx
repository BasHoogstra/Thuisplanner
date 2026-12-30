import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { huishouden } from './data/demo';
import { isGeldigeDatum, naarDatum, naarTijd } from './lib/datum';
import { Ctx, type AgendaStand, type AppContext, type LokaalContext, type Scherm } from './lib/context';
import { useDemoStaat } from './lib/store';
import type { Acties, Staat } from './lib/acties';
import type { Huishouden } from './lib/types';
import { beslisDoel, type ItemDoel } from './lib/meldingen/doel';
import { appConfig, sessieVoor, useSessie, type LokaleConfig, type Momentopname, type Sessie, type UitnodigingVoorMij } from './lib/lokaal/sessie';
import { useLokaleStaat } from './lib/lokaal/staat';
import { naarHuishouden } from './lib/lokaal/omzetten';
import { Navigatie } from './components/Navigatie';
import { Foutgrens } from './components/Foutgrens';
import { Laadpoort } from './components/Laadpoort';
import { ItemVenster, type VensterOpdracht } from './components/ItemVenster';
import { NieuweVersie } from './components/NieuweVersie';
import { DemoBalk } from './components/DemoBalk';
import { Inloggen, KeuzeVenster, LokaleBalk, Wachten } from './components/Lokaal';
import { EvenGeduld, UitnodigingAccepteren, Welkom } from './components/Onboarding';
import { leesUitnodiging, vangUitnodiging, vergeetUitnodiging } from './lib/uitnodiging';
import { Vandaag } from './screens/Vandaag';
import { Agenda } from './screens/Agenda';
import { Boodschappen } from './screens/Boodschappen';
import { Meer } from './screens/Meer';
import { Vakanties } from './screens/Vakanties';
import { Spullen } from './screens/Spullen';
import { SpullenCtx, useDemoSpullen } from './lib/spullen/opslag';
import { SpullenLaag, useSpullenInvoer } from './components/SpullenVensters';
import { useSupabaseSpullen } from './lib/spullen/opslag-supabase';
import type { Toestand } from '../../sync/thuisplanner-sync.js';

import { Plannen } from './screens/Plannen';
import { Notities } from './screens/Notities';
import { plannenAan, schermVoor } from './lib/plan';
import { evenementenAan, evenementSchermVoor } from './lib/evenement';
import { Evenementen } from './screens/Evenementen';
import { geheugenVoor, notitiesAan, type NotitieGeheugen } from './lib/notitie';
import { Instellingen, INSTELLINGEN_PADEN, type InstellingenPad } from './screens/Instellingen';
import { useDemoVoorkeuren, useServerVoorkeuren, type VoorkeurenToegang } from './lib/voorkeuren-opslag';
import { isNieuweStart, metWaarde, neemStartBeurt, STANDAARD, startDoel } from './lib/voorkeuren';
import { geheugenApi, serverApi } from './lib/meldingen/api';
import { browserToestel } from './lib/meldingen/toestel';
import { geheugenOpslag, useMeldingen, type MeldingenToegang } from './lib/meldingen/opslag';
import { useUiterlijk, type UiterlijkToegang } from './lib/uiterlijk';
import { MislukteInvoer } from './lib/mislukte-invoer';

const SCHERMEN: Scherm[] = ['vandaag', 'agenda', 'boodschappen', 'meer', 'vakanties', 'spullen', 'plannen', 'evenementen', 'notities', 'instellingen'];
const TITELS: Record<Scherm, string> = { vandaag: 'Overzicht', agenda: 'Agenda', boodschappen: 'Boodschappen', meer: 'Meer', vakanties: 'Vakanties', spullen: 'Spullen & documenten', plannen: 'Plannen', evenementen: 'Evenementen', notities: 'Notities', instellingen: 'Persoonlijke instellingen' };

/** decodeURIComponent zonder fout: een kapot adres (een losse %) wordt gewoon een onbekend id. */
function ontcijfer(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}


/**
 * "#/agenda" → agenda; "#/agenda/<id>/<datum>" → die afspraak op die dag; "#/taak/<id>" → die taak (meldingen);
 * "#/vakanties/<id>" → die vakantie (F8); "#/spullen/<pad>" → Spullen & documenten; "#/plannen/<id>" → dat plan (besluit 18);
 * "#/notities/<id>" → die notitie (besluit 22);
 * "#/instellingen/<deel>" → Persoonlijke instellingen (besluit 20), ook "#/instellingen/meldingen/<deel>".
 */
function uitHash(): { scherm: Scherm; vakantie: string | null; spullen: string; plan: string | null; evenement: string | null; notitie: string | null; instellingen: InstellingenPad; item: ItemDoel | null } {
  const [h, id, ...rest] = window.location.hash.replace('#/', '').replace('#', '').split('/') as [Scherm, string | undefined, ...string[]];
  const leeg = { vakantie: null, spullen: '', plan: null, evenement: null, notitie: null, instellingen: '' as const, item: null };
  if ((h as string) === 'taak') return { ...leeg, scherm: 'agenda', item: id ? { soort: 'taak', id: ontcijfer(id) } : null };
  if (!SCHERMEN.includes(h)) return { ...leeg, scherm: 'vandaag' };
  const deel = [id, ...rest.slice(0, 1)].filter(Boolean).join('/');
  return { scherm: h, vakantie: h === 'vakanties' && id ? decodeURIComponent(id) : null, spullen: h === 'spullen' ? [id, ...rest].filter(Boolean).join('/') : '',
    plan: h === 'plannen' && id ? decodeURIComponent(id) : null,
    evenement: h === 'evenementen' && id ? decodeURIComponent(id) : null,
    notitie: h === 'notities' && id ? ontcijfer(id) : null,
    instellingen: h === 'instellingen' && INSTELLINGEN_PADEN.includes(deel as InstellingenPad) ? deel as InstellingenPad
      : h === 'instellingen' && INSTELLINGEN_PADEN.includes(id as InstellingenPad) ? id as InstellingenPad : '',
    item: h === 'agenda' && id ? { soort: 'afspraak', id: ontcijfer(id), datum: rest[0] && isGeldigeDatum(rest[0]) ? rest[0] : null } : null };
}
function schermUitHash(): Scherm { return uitHash().scherm; }

/**
 * Demo-klok. Met ?nu=2026-10-10T11:20 in de adresbalk zet je de tijd vast (voor tests en screenshots).
 * Zonder parameter loopt de echte klok.
 */
function useKlok(): Date {
  const vast = useMemo(() => {
    const p = new URLSearchParams(window.location.search).get('nu');
    const d = p ? new Date(p) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  }, []);
  const [nu, zetNu] = useState(() => vast ?? new Date());
  useEffect(() => {
    if (vast) return;
    const t = window.setInterval(() => zetNu(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, [vast]);
  return nu;
}

// Demo: met ?agenda=a begint de Agenda in variant A (tests en schermafbeeldingen).
const demoBegin = () => new URLSearchParams(window.location.search).get('agenda') === 'a' ? metWaarde(STANDAARD, 'agenda.stijl', 'a') : STANDAARD;

/**
 * Twee modi met dezelfde schermen:
 * - demo (standaard): alles in het geheugen van dit tabblad, fictieve gegevens uit data/demo.ts;
 * - lokaal: een lokale Supabase met fictieve accounts (zie scripts/lokaal.mjs en docs/thuisplanner-app.md).
 * De modus volgt uit de bouwomgeving (VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY; staging, bèta en productie alleen
 * met VITE_OMGEVING, zie lib/omgeving.ts). Een niet-toegestaan adres of een online build zonder configuratie wordt
 * geweigerd, nooit stil vervangen door de demo (N4).
 */
export function App() {
  const keuze = useMemo(() => {
    try { return { config: appConfig(), fout: null }; } catch (e) { return { config: null, fout: (e as Error).message }; }
  }, []);
  if (keuze.fout) return <div className="schil"><main className="hoofd"><div className="scherm"><p role="alert">{keuze.fout}</p></div></main></div>;
  if (keuze.config) return <LokaleApp config={keuze.config} />;
  return <DemoApp />;
}

function DemoApp() {
  const klok = useKlok();
  const vandaag = naarDatum(klok);
  const demo = useDemoStaat(vandaag);
  // Mijn spullen & Documenten: alleen in de demo. Het echte pad volgt na de migratie, met een eigen akkoord.
  // Een spul dat persoonlijk wordt, verliest zijn taken (zoals online): de taken blijven, zonder koppeling.
  const items = useRef(demo.staat.items);
  items.current = demo.staat.items;
  const { bijwerken } = demo;
  const takenLos = useCallback((spulId: string) => {
    for (const t of items.current) if (t.soort === 'taak' && t.spulId === spulId) bijwerken({ ...t, spulId: null });
  }, [bijwerken]);
  const opslag = useDemoSpullen(vandaag, huishouden.ik, demo.meld, takenLos);
  const { invoer, startInvoer, sluitInvoer } = useSpullenInvoer();
  const spullen = useMemo(() => ({ ...opslag, startInvoer }), [opslag, startInvoer]);
  // De demo-extra's gaan apart naar de schermen (ctx.demo); de rest is hetzelfde contract als online (acties.ts).
  const { kiesScenario, vervangAlles: _alleenDemo, ...data } = demo;
  const demoExtra = useMemo(() => ({ scenario: demo.staat.scenario, kiesScenario }), [demo.staat.scenario, kiesScenario]);
  const voorkeuren = useDemoVoorkeuren(demoBegin);
  const uiterlijk = useUiterlijk(null, true);
  // Pushmeldingen (fase 1): alleen met VITE_MELDINGEN=aan, met de RPC's nagebootst in het geheugen van dit tabblad.
  const meldingAfh = useMemo(() => ({ api: geheugenApi(), toestel: browserToestel(), opslag: geheugenOpslag() }), []);
  const meldingen = useMeldingen({ ...meldingAfh, account: 'demo', voorkeuren, aan: import.meta.env.VITE_MELDINGEN === 'aan' });
  return (
    <SpullenCtx.Provider value={spullen}>
      <Schil klok={klok} data={data} demo={demoExtra} huishouden={huishouden} voorkeuren={voorkeuren} uiterlijk={uiterlijk} meldingen={meldingen} balk={<DemoBalk />} titelSoort="demo">
        <SpullenLaag invoer={invoer} sluit={sluitInvoer} />
      </Schil>
    </SpullenCtx.Provider>
  );
}

function LokaleApp({ config }: { config: LokaleConfig }) {
  // Eén sessie per pagina, buiten React: unmount of StrictMode stopt de synchronisatie niet.
  const sessie = sessieVoor(config);
  const snap = useSessie(sessie);
  useEffect(() => { void sessie.herstel(); }, [sessie]);
  // Een uitnodiging uit de link (zie lib/uitnodiging.ts): bij het openen al uit de adresbalk gehaald; ook als de link
  // wordt geopend terwijl de app al draait.
  const [uitnodiging, zetUitnodiging] = useState<string | null>(() => leesUitnodiging());
  useEffect(() => {
    const opHash = () => { const t = vangUitnodiging(); if (t) zetUitnodiging(t); };
    window.addEventListener('hashchange', opHash);
    return () => window.removeEventListener('hashchange', opHash);
  }, []);
  const sluitUitnodiging = useCallback(() => { vergeetUitnodiging(); zetUitnodiging(null); }, []);
  // Een uitnodiging uit "Uitnodigingen voor jou" die je bekijkt (het hele object: na accepteren staat hij niet meer in de lijst).
  const [bekijk, zetBekijk] = useState<UitnodigingVoorMij | null>(null);
  // "Later" op Vandaag: de melding blijft weg tot de app opnieuw opent; de lijst in Meer blijft.
  const [later, zetLater] = useState<ReadonlySet<string>>(() => new Set());
  // Terug in de app (ander tabblad, telefoon weer aan): is er intussen een uitnodiging bijgekomen of vervallen?
  useEffect(() => {
    const opZicht = () => { if (document.visibilityState === 'visible') { void sessie.opnieuwVerbinden(); void sessie.verversUitnodigingen(); } };
    // Netwerk terug: direct opnieuw proberen (nooit uitloggen door een netwerkstoring; zie Sessie.wachtOpVerbinding).
    const opOnline = () => { void sessie.opnieuwVerbinden(); };
    document.addEventListener('visibilitychange', opZicht);
    window.addEventListener('online', opOnline);
    return () => { document.removeEventListener('visibilitychange', opZicht); window.removeEventListener('online', opOnline); };
  }, [sessie]);

  if (snap.fase === 'verbinding' || snap.fase === 'onderhoud') return <Wachten sessie={sessie} snap={snap} />;

  // Bij het openen controleert herstel() eerst de bewaarde sessie (soms met een tokenvernieuwing via het netwerk). Dan
  // nooit even het inlogscherm, maar het opstartscherm; inloggen alleen als dat echt nodig is (fase 'uitgelogd').
  if (snap.fase === 'start') return <EvenGeduld sessie={sessie} />;
  if (!snap.account) return <Inloggen sessie={sessie} snap={snap} uitnodiging={uitnodiging !== null} />;
  // Ingelogd met een uitnodiging: eerst die (ook als je al in een ander huishouden zit). Accepteren gebeurt nooit vanzelf.
  if (uitnodiging) return <UitnodigingAccepteren sessie={sessie} snap={snap} bron={{ soort: 'link', token: uitnodiging }} sluit={sluitUitnodiging} />;
  if (bekijk) return <UitnodigingAccepteren key={bekijk.id} sessie={sessie} snap={snap} bron={{ soort: 'lijst', u: bekijk }} sluit={() => zetBekijk(null)} />;
  if (snap.fase === 'geen-huishouden') return <Welkom sessie={sessie} snap={snap} opUitnodiging={zetUitnodiging} opBekijk={zetBekijk} />;
  if (snap.fase !== 'actief' || !snap.toestand || !snap.huishouden) return <EvenGeduld sessie={sessie} />;
  const uitnodigingen: LokaalContext['uitnodigingen'] = {
    lijst: snap.uitnodigingen,
    melding: snap.uitnodigingen.filter(u => !later.has(u.id)),
    bekijk: zetBekijk,
    later: () => zetLater(new Set([...later, ...snap.uitnodigingen.map(u => u.id)])),
  };
  return <IngelogdeApp sessie={sessie} snap={snap} uitnodigingen={uitnodigingen} />;
}

/** De tabtitel per omgeving. Bèta en productie: gewoon "Thuisplanner" (besluit O7: geen markering bovenaan). */
const TITELSOORT: Record<LokaleConfig['omgeving'], string | null> = { lokaal: 'lokaal', staging: 'testomgeving', beta: null, productie: null };

function IngelogdeApp({ sessie, snap, uitnodigingen }: { sessie: Sessie; snap: Momentopname; uitnodigingen: LokaalContext['uitnodigingen'] }) {
  const klok = useKlok();
  const vandaag = naarDatum(klok);
  const t = snap.toestand!;
  const hh = useMemo(() => naarHuishouden(t, snap.huishouden!.naam), [t, snap.huishouden]);
  const { keuze, sluitKeuze, opnieuwProberen, vergeten, herinvoeren, syncMeldingWeg, ...data } = useLokaleStaat(sessie, snap, vandaag, hh);
  // Besluit 20: alleen met VITE_VOORKEUREN=aan (en migratie 20261124120000); anders null en overal de standaard.
  const online = t.status === 'verbonden' || t.status === 'synchroniseren';
  const voorkeuren = useServerVoorkeuren(sessie.client, snap.account!.id, online, data.meld, !!sessie.config.voorkeuren);
  // Uiterlijk (licht/donker en palet): alleen met VITE_UITERLIJK=aan; te vinden onder Persoonlijke instellingen.
  const uiterlijk = useUiterlijk(snap.account!.id, import.meta.env.VITE_UITERLIJK === 'aan');
  // Pushmeldingen (fase 1, contract §7): alleen met VITE_MELDINGEN=aan, en alleen samen met de voorkeuren.
  const meldingAfh = useMemo(() => ({ api: serverApi(sessie.client), toestel: browserToestel() }), [sessie.client]);
  const meldingen = useMeldingen({ ...meldingAfh, account: snap.account!.id, voorkeuren, aan: !!sessie.config.meldingen && !!voorkeuren });
  // Uitloggen: Sessie.uitloggen() en uitloggenOveral() melden eerst dit toestel af (ontwerp §6.6; lib/meldingen/afmelden.ts).
  const lokaal: LokaalContext = {
    omgeving: sessie.config.omgeving,
    plannen: !!sessie.config.plannen,
    evenementen: !!sessie.config.evenementen,
    notities: !!sessie.config.notities,
    sessiediagnose: !!sessie.config.sessiediagnose,
    beheer: {
      client: sessie.client,
      huishouden: snap.huishouden!,
      huishoudens: snap.huishoudens,
      leden: t.leden,
      kies: (id: string) => { void sessie.kiesHuishouden(id); },
    },
    uitnodigingen,
    account: snap.account?.email ?? '',
    accountBeheer: {
      uitloggenOveral: (o?: { wissen?: boolean }) => sessie.uitloggenOveral(o),
      wijzigAdres: (n: string) => sessie.wijzigAdres(n),
      bevestigAdres: (e: string, c: string, t?: string | null) => sessie.bevestigAdres(e, c, t),
      wijziging: snap.adreswijziging,
      captchaSitekey: sessie.config.turnstile ?? null,
    },
    status: t.status,
    opgehaald: t.laatstOpgehaald !== null,
    opslagDuurzaam: t.opslagDuurzaam,
    syncMelding: t.melding,
    syncMeldingWeg,
    openstaand: sessie.syncObject?.openstaand ?? [],
    opnieuwProberen,
    vergeten,
    herinvoeren,
    onbevestigdOpToestel: () => sessie.onbevestigdAantal(),
    nakijken: () => sessie.nakijken(),
    uitloggen: (o?: { wissen?: boolean }) => { void sessie.uitloggen(o); },
  };
  const schil = (extra?: ReactNode) => (
    <Schil klok={klok} data={data} huishouden={hh} lokaal={lokaal} voorkeuren={voorkeuren} uiterlijk={uiterlijk} meldingen={meldingen} balk={<LokaleBalk />} titelSoort={TITELSOORT[sessie.config.omgeving]}>
      {keuze && <KeuzeVenster keuze={keuze} sluit={sluitKeuze} />}
      {extra}
    </Schil>
  );
  // Mijn spullen & Documenten alleen met VITE_SPULLEN=aan (en migratie 29): anders precies de app van daarvoor.
  if (!sessie.config.spullen) return schil();
  return <EchteSpullen sessie={sessie} toestand={t} meld={data.meld}>{schil}</EchteSpullen>;
}

/** De echte spullen-opslag als context, met de invoerlaag (dezelfde schermen als de demo). */
function EchteSpullen({ sessie, toestand, meld, children }: { sessie: Sessie; toestand: Toestand; meld: (tekst: string) => void;
  children: (extra: ReactNode) => ReactNode }) {
  const opslag = useSupabaseSpullen(sessie, toestand, meld);
  const { invoer, startInvoer, sluitInvoer } = useSpullenInvoer();
  const spullen = useMemo(() => ({ ...opslag, startInvoer }), [opslag, startInvoer]);
  return <SpullenCtx.Provider value={spullen}>{children(<SpullenLaag invoer={invoer} sluit={sluitInvoer} />)}</SpullenCtx.Provider>;
}

function Schil({ klok, data, demo, huishouden: hh, voorkeuren, uiterlijk = null, meldingen = null, balk, lokaal, titelSoort, children }: {
  klok: Date; data: Acties & { staat: Staat }; demo?: AppContext['demo']; huishouden: Huishouden; voorkeuren: VoorkeurenToegang | null;
  uiterlijk?: UiterlijkToegang | null;
  meldingen?: MeldingenToegang | null;
  balk: ReactNode; lokaal?: LokaalContext;
  /** Tussen haakjes achter "Thuisplanner" in de tabtitel; null (bèta, productie): geen toevoeging. */
  titelSoort: string | null; children?: ReactNode;
}) {
  const vandaag = naarDatum(klok);
  // Besluit 20 (aangevuld 25 november 2026): het startscherm, hoogstens één keer per paginalading (neemStartBeurt), met de
  // stand die bij het openen al op dit toestel bekend was. Zonder adres altijd; met een gewoon hoofdscherm alleen bij een
  // echte nieuwe start; een link naar een item, of herladen, houdt het adres (zie startDoel).
  const [start] = useState(() => {
    if (!neemStartBeurt()) return null;
    const doel = startDoel(window.location.hash, voorkeuren?.bijStart ?? null, isNieuweStart());
    if (!doel) return null;
    const scherm: Scherm = doel === 'taken' ? 'agenda' : doel;
    // Het adres meteen goed (zonder extra stap in de geschiedenis): herladen opent hetzelfde scherm.
    try { window.history.replaceState(window.history.state, '', `#/${scherm}`); } catch { /* geen geschiedenis: alleen het scherm */ }
    return { scherm, doel };
  });
  const [schermKeuze, zetScherm] = useState<Scherm>(() => start?.scherm ?? schermUitHash());
  // Plannen (besluit 18): in de demo altijd; in lokaal en staging alleen met VITE_PLANNEN=aan (anders geen route).
  // Persoonlijke instellingen (besluit 20): alleen als er voorkeuren zijn.
  // Evenementen: in de demo altijd; online alleen met VITE_EVENEMENTEN=aan (anders geen route).
  // Notities (besluit 22): in lokaal en online alleen met VITE_NOTITIES=aan (anders geen route).
  const gekozen = evenementSchermVoor(schermVoor(schermKeuze === 'instellingen' && !voorkeuren ? 'meer' : schermKeuze, plannenAan({ lokaal })), evenementenAan({ lokaal }));
  const scherm = gekozen === 'notities' && !notitiesAan({ lokaal }) ? 'vandaag' : gekozen;
  const [vakantie, zetVakantie] = useState<string | null>(() => uitHash().vakantie);
  const [spullenPad, zetSpullenPad] = useState<string>(() => uitHash().spullen);
  const [plan, zetPlan] = useState<string | null>(() => uitHash().plan);
  const [evenement, zetEvenement] = useState<string | null>(() => uitHash().evenement);
  const [notitie, zetNotitie] = useState<string | null>(() => uitHash().notitie);
  const [instellingenPad, zetInstellingenPad] = useState<InstellingenPad>(() => uitHash().instellingen);
  const [itemDoel, zetItemDoel] = useState<ItemDoel | null>(() => uitHash().item);
  const [venster, zetVenster] = useState<VensterOpdracht | null>(null);
  // Besluit 20: de Agenda opent in de eigen standaardweergave en met "Iedereen" of "Ik". Daarna blijft de Agenda staan waar
  // je was (ook na even een ander scherm), zoals altijd.
  const [agenda, zetAgendaStand] = useState<AgendaStand>(() => {
    const v = voorkeuren?.bijStart ?? null;
    return {
      weergave: start?.doel === 'taken' ? 'taken' : v?.agendaWeergave ?? 'week',
      datum: vandaag,
      filter: v?.agendaWie === 'ik' ? hh.ik : null,
    };
  });
  const zetAgenda = useCallback((s: Partial<AgendaStand>) => zetAgendaStand(a => ({ ...a, ...s })), []);
  // Agenda 2.0: de keuze tussen A en B. Online alleen met VITE_AGENDA_A=aan, en dat pas met migratie 20261215120000.
  const agendaStijl = demo || import.meta.env.VITE_AGENDA_A === 'aan' ? voorkeuren?.voorkeuren.agendaStijl : undefined;
  const hoofd = useRef<HTMLElement>(null);

  useEffect(() => {
    const opHash = () => {
      const u = uitHash();
      zetScherm(u.scherm); zetVakantie(u.vakantie); zetSpullenPad(u.spullen); zetPlan(u.plan); zetEvenement(u.evenement); zetNotitie(u.notitie); zetInstellingenPad(u.instellingen);
      // Een nieuwe route zonder item (zelf genavigeerd): een wachtend meldingsdoel vervalt (review PR #98).
      zetItemDoel(u.item);
    };
    window.addEventListener('hashchange', opHash);
    return () => window.removeEventListener('hashchange', opHash);
  }, []);

  useEffect(() => { document.title = `${TITELS[scherm]} · Thuisplanner${titelSoort ? ` (${titelSoort})` : ''}`; }, [scherm, titelSoort]);

  const gaNaar = useCallback((s: Scherm) => {
    if (window.location.hash !== `#/${s}`) window.location.hash = `#/${s}`;
    zetScherm(s);
    zetVakantie(null);
    zetSpullenPad('');
    zetPlan(null);
    zetEvenement(null);
    zetNotitie(null);
    zetInstellingenPad('');
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);
  const openInstellingen = useCallback((pad: InstellingenPad) => {
    const doel = pad ? `#/instellingen/${pad}` : '#/instellingen';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('instellingen');
    zetInstellingenPad(pad);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);
  const openVakantie = useCallback((id: string | null) => {
    const doel = id ? `#/vakanties/${encodeURIComponent(id)}` : '#/vakanties';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('vakanties');
    zetVakantie(id);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);
  const openPlan = useCallback((id: string | null) => {
    const doel = id ? `#/plannen/${encodeURIComponent(id)}` : '#/plannen';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('plannen');
    zetPlan(id);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);
  const openEvenement = useCallback((id: string | null) => {
    const doel = id ? `#/evenementen/${encodeURIComponent(id)}` : '#/evenementen';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('evenementen');
    zetEvenement(id);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);

  const openNotitie = useCallback((id: string | null) => {
    const doel = id ? `#/notities/${encodeURIComponent(id)}` : '#/notities';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('notities');
    zetNotitie(id);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);

  const openSpullen = useCallback((pad = '') => {
    const doel = pad ? `#/spullen/${pad}` : '#/spullen';
    if (window.location.hash !== doel) window.location.hash = doel;
    zetScherm('spullen');
    zetSpullenPad(pad);
    window.scrollTo({ top: 0 });
    hoofd.current?.focus({ preventScroll: true });
  }, []);

  // De melding staat in de staat (zie store.ts); hier verdwijnt hij vanzelf na een paar seconden.
  const melding = data.staat.melding;
  const { meldingWeg } = data;
  useEffect(() => {
    if (!melding) return;
    const t = window.setTimeout(() => meldingWeg(melding.id), melding.ongedaan ? 6000 : 3500);
    return () => window.clearTimeout(t);
  }, [melding, meldingWeg]);

  const sluitVenster = useCallback(() => zetVenster(null), []);

  // Een adres naar één afspraak of taak (een melding): de dag of de takenlijst, met het item open. Is het er niet (meer)
  // of mag je het niet zien, dan één rustige regel die niet verraadt of het privé was (contract §7). In de lokale modus
  // pas als de gegevens er zijn.
  const status = lokaal?.status;
  const opgehaald = lokaal ? lokaal.opgehaald : true;
  const { meld } = data;
  const items = data.staat.items;
  useEffect(() => {
    if (!itemDoel || status === 'laden') return;
    const b = beslisDoel(itemDoel, items, hh.ik, opgehaald);
    if (!b) return;
    const gevonden = b.gevonden;
    if (itemDoel.soort === 'afspraak') zetAgenda({ weergave: 'dag', datum: b.datum ?? vandaag, filter: null });
    else zetAgenda({ weergave: 'taken', filter: null });
    try { window.history.replaceState(window.history.state, '', '#/agenda'); } catch { /* alleen het scherm */ }
    zetScherm('agenda');
    zetItemDoel(null);
    if (gevonden) zetVenster({ type: 'bewerk', id: gevonden });
    else meld(itemDoel.soort === 'afspraak' ? 'Deze afspraak is er niet (meer).' : 'Deze taak is er niet (meer).');
  }, [itemDoel, status, opgehaald, items, hh.ik, vandaag, zetAgenda, meld]);

  // Leeg zodra het lid verandert (een ander account of huishouden); uitloggen haalt deze component zelf weg.
  const geheugen = useRef<NotitieGeheugen | null>(null);
  geheugen.current = geheugenVoor(geheugen.current, hh.ik);
  // Mislukte invoer van de invoerregels: leeg zodra het lid verandert (een ander account of huishouden).
  const mislukt = useRef<{ van: string; invoer: MislukteInvoer } | null>(null);
  if (mislukt.current?.van !== hh.ik) mislukt.current = { van: hh.ik, invoer: new MislukteInvoer() };
  const ctx: AppContext = {
    mislukteInvoer: mislukt.current.invoer,
    ...data,
    huishouden: hh,
    vandaag,
    nu: naarTijd(klok),
    uur: klok.getHours(),
    lid: id => hh.leden.find(l => l.id === id),
    // Zonder soort: de zin bepaalt het (K1). De knoppen Afspraak en Taak in het dagoverzicht geven er wel een mee.
    openToevoegen: (soort, datum) => zetVenster({ type: 'nieuw', soort, datum }),
    openItem: id => zetVenster({ type: 'bewerk', id }),
    gaNaar,
    vakantie,
    openVakantie,
    spullenPad,
    openSpullen,
    plan,
    openPlan,
    evenement,
    openEvenement,
    notitie,
    notitieGeheugen: geheugen.current,
    openNotitie,
    agenda,
    zetAgenda,
    agendaStijl,
    voorkeuren,
    uiterlijk,
    instellingenPad,
    openInstellingen,
    meldingen,
    lokaal,
    demo,
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="schil">
        {balk}
        <NieuweVersie openstaand={() => !!mislukt.current?.invoer.heeftIets() || !!lokaal?.openstaand.some(o => !o.zonderInhoud)} />
        <Navigatie actief={scherm} />
        <main ref={hoofd} tabIndex={-1} className="hoofd" aria-label={TITELS[scherm]}>
          {/* N2: loopt een scherm vast, dan een rustige melding; de navigatie blijft werken en een ander scherm begint opnieuw. */}
          <Foutgrens key={scherm} plek={TITELS[scherm]} omgeving={lokaal?.omgeving ?? 'demo'}>
            <Laadpoort scherm={scherm} titel={TITELS[scherm]}>
            {scherm === 'vandaag' && <Vandaag />}
            {scherm === 'agenda' && <Agenda />}
            {scherm === 'boodschappen' && <Boodschappen />}
            {scherm === 'meer' && <Meer />}
            {scherm === 'vakanties' && <Vakanties />}
            {scherm === 'spullen' && <Spullen />}
            {scherm === 'plannen' && <Plannen />}
            {scherm === 'evenementen' && <Evenementen />}
            {scherm === 'notities' && <Notities />}
            {scherm === 'instellingen' && <Instellingen />}
            </Laadpoort>
          </Foutgrens>
        </main>
        {venster && (
          <Foutgrens plek="Toevoegen of aanpassen" omgeving={lokaal?.omgeving ?? 'demo'} sluit={sluitVenster}>
            {/* Sluit alleen dít venster: een trage opslag die later klaar is, sluit geen venster dat je intussen opende. */}
            <ItemVenster opdracht={venster} sluit={() => zetVenster(v => (v === venster ? null : v))} />
          </Foutgrens>
        )}
        {children}
        <div className="melding-plek" aria-live="polite">
          {melding && (
            <div className="melding" key={melding.id} role="status">
              <span>{melding.tekst}</span>
              {/* Alleen als deze handeling echt terug kan (acties.ts: ongedaan is een mogelijkheid, geen belofte). */}
              {melding.ongedaan && data.ongedaan && (
                <button className="melding-knop" onClick={data.ongedaan}>
                  Ongedaan maken
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}
