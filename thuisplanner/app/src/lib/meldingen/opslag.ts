// Pushmeldingen fase 1, spoor 1c: de stand van meldingen op dit toestel en wat de schermen ermee kunnen
// (ontwerp §5.2–§5.5 en §6.6; contract §3).
//
// - Bij elke start: touch_push_device en de vergelijking van Notification.permission en getSubscription() met de server
//   (via de hash van het endpoint). Toestemming ingetrokken: opruimen. Abonnement weg maar toestemming aan: stil opnieuw.
// - Aanzetten gebeurt alleen binnen een tik (aanzetten()): eerst de systeemvraag, dan het abonnement, dan de server.
// - Uitloggen: eerst unregister_push_device en unsubscribe (afmelden()), dan pas het afmelden van het account.
//
// "Dit account zette meldingen aan op dit toestel" staat als merkje per account op dit toestel (id en hash, geen
// endpoint of sleutel). Alleen met dat merkje registreert de app een toestel zonder tik opnieuw: een abonnement van iets
// anders (zoals de pushproef) wordt nooit vanzelf een meldingentoestel.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endpointHash, type Beschikbaar, type Label, type MeldingenApi, type Soort, type Toestel } from './api';
import { tijdzone, type PushToestel, type ToestelStand } from './toestel';
import type { VoorkeurenToegang } from '../voorkeuren-opslag';
import { foutTekst } from '../foutcodes';

export type Inhoud = 'kort' | 'details';

/**
 * - niet-ondersteund: deze browser kan geen meldingen tonen;
 * - beginscherm: iPhone/iPad in Safari, eerst "Zet op beginscherm";
 * - geweigerd: de gebruiker weigerde eerder; Thuisplanner vraagt niet opnieuw;
 * - opnieuw: toestemming staat aan, maar het abonnement is weg en kon niet stil terug;
 * - uit / aan: de schakelaar.
 */
export type Stand = 'laden' | 'niet-ondersteund' | 'beginscherm' | 'geweigerd' | 'opnieuw' | 'uit' | 'aan';

export interface MeldingenToegang {
  /** null: nog niet bekend (of niet op te halen); dan toont de app niets van meldingen. */
  beschikbaar: Beschikbaar | null;
  /** Is meldingen_beschikbaar() al een keer gevraagd (gelukt of niet)? */
  geladen: boolean;
  /** Doet dit account mee (er is minstens één soort)? Zo niet: geen rij "Meldingen". */
  zichtbaar: boolean;
  heeft: (s: Soort) => boolean;
  stand: Stand;
  label: Label;
  ditToestel: Toestel | null;
  aantalToestellen: number;
  /** Stond meldingen hier ooit aan (of is het account bewust uit)? Voor "Uit" tegenover "Nog niet aangezet". */
  eerderAan: boolean;
  bezig: boolean;
  /** Na "Doorgaan" in de uitleg. De eerste stap is de systeemvraag (binnen de tik). */
  aanzetten: (inhoud: Inhoud) => Promise<'aan' | 'geweigerd' | 'fout'>;
  /** Dit toestel is al bekend en de toestemming staat: alleen weer aan, zonder uitleg. */
  weerAan: () => Promise<boolean>;
  /** Uit op dit toestel; het account blijft aan voor de andere toestellen. */
  uitzetten: () => Promise<boolean>;
  proefmelding: () => Promise<string>;
  toestellen: () => Promise<Toestel[] | null>;
  zetToestel: (id: string, aan: boolean) => Promise<boolean>;
  verwijderToestel: (id: string) => Promise<boolean>;
  /** Bij uitloggen, vóór het afmelden van het account. Wacht hoogstens een paar seconden. */
  afmelden: () => Promise<void>;
}

export interface Merkje { id: string; hash: string }
type Opslag = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const VOORVOEGSEL = 'thuisplanner-meldingen:';

export function leesMerkje(opslag: Opslag | undefined, account: string): Merkje | null {
  try {
    const t = opslag?.getItem(VOORVOEGSEL + account);
    const m = t ? JSON.parse(t) as Partial<Merkje> : null;
    return m && typeof m.id === 'string' && typeof m.hash === 'string' ? { id: m.id, hash: m.hash } : null;
  } catch { return null; }
}
function bewaarMerkje(opslag: Opslag | undefined, account: string, m: Merkje | null) {
  try {
    if (m) opslag?.setItem(VOORVOEGSEL + account, JSON.stringify(m));
    else opslag?.removeItem(VOORVOEGSEL + account);
  } catch { /* geen opslag: de volgende start vraagt het de server */ }
}

/** Een geheugenopslag (de demo: herladen begint opnieuw, zoals de rest van de demo). */
export function geheugenOpslag(): Opslag {
  const m = new Map<string, string>();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } };
}

/** Hoogstens `ms` wachten; uitloggen mag nooit blijven hangen op een trage verbinding. */
function binnen<T>(werk: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(undefined), ms);
    werk.then(w => { clearTimeout(t); resolve(w); }, () => { clearTimeout(t); resolve(undefined); });
  });
}

export const AFMELDEN_MS = 4000;
/** Het abonnement op dit toestel lezen of opzeggen (lokaal, normaal meteen klaar). */
export const ZEG_OP_MS = 1000;

export interface MeldingenOpties {
  api: MeldingenApi;
  toestel: PushToestel;
  account: string;
  voorkeuren: VoorkeurenToegang | null;
  /** false: VITE_MELDINGEN staat uit; dan doet de hook niets en geeft hij null. */
  aan: boolean;
  opslag?: Opslag;
}

export function useMeldingen({ api, toestel, account, voorkeuren, aan, opslag = globalThis.localStorage }: MeldingenOpties): MeldingenToegang | null {
  const [beschikbaar, zetBeschikbaar] = useState<Beschikbaar | null>(null);
  const [geladen, zetGeladen] = useState(false);
  const [browser, zetBrowser] = useState<ToestelStand>(() => toestel.stand());
  const [ditToestel, zetDitToestel] = useState<Toestel | null>(null);
  const [aantal, zetAantal] = useState(0);
  const [opnieuw, zetOpnieuw] = useState(false);
  const [gecontroleerd, zetGecontroleerd] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const [merkje, zetMerkjeState] = useState<Merkje | null>(() => leesMerkje(opslag, account));
  const actief = useRef(true);
  const mislukt = useRef(false);
  const vk = useRef(voorkeuren);
  vk.current = voorkeuren;

  const zetMerkje = useCallback((m: Merkje | null) => { bewaarMerkje(opslag, account, m); if (actief.current) zetMerkjeState(m); }, [opslag, account]);

  /** De lijst van de server, met "dit toestel" (via de hash). */
  const haalToestellen = useCallback(async (hash: string | null) => {
    const r = await api.toestellen(hash);
    if (!r.ok || !actief.current) return r.ok ? r.data : null;
    zetDitToestel(r.data.find(t => t.isDitToestel) ?? null);
    zetAantal(r.data.length);
    return r.data;
  }, [api]);

  /** De controle bij elke start (ontwerp §6.6). */
  const controleer = useCallback(async () => {
    const b = await api.beschikbaar();
    if (!actief.current) return;
    zetGeladen(true);
    mislukt.current = !b.ok;
    if (!b.ok) { zetBeschikbaar(null); return; }
    zetBeschikbaar(b.data);
    if (!b.data.soorten.length) return;
    const st = toestel.stand();
    zetBrowser(st);
    const m = leesMerkje(opslag, account);
    if (!st.ondersteund) { await haalToestellen(null); zetGecontroleerd(true); return; }
    let sub = await toestel.abonnement();
    if (st.toestemming !== 'granted') {
      // Toestemming ingetrokken (of nooit gegeven): een toestel van dit account op de server ruimt de app op.
      if (m) {
        await api.verwijder(m.id);
        if (sub) await toestel.zegOp();
        zetMerkje(null);
      }
      zetOpnieuw(false);
      await haalToestellen(null);
      zetGecontroleerd(true);
      return;
    }
    if (!sub && m) sub = await toestel.abonneer();   // abonnement weg, toestemming nog aan: stil opnieuw
    if (!sub) {
      zetOpnieuw(!!m);
      await haalToestellen(null);
      zetGecontroleerd(true);
      return;
    }
    zetOpnieuw(false);
    const hash = await endpointHash(sub.endpoint);
    const t = await api.touch(hash, tijdzone());
    if (t.ok && !t.data && m) {
      // De server kent dit toestel niet (meer): na een nieuw abonnement, een opruimronde of een ander account op dit
      // toestel. Dit account had het aangezet, dus opnieuw registreren (het oude toestel-id vervalt).
      const r = await api.registreer(sub, st.label, tijdzone());
      if (r.ok) {
        if (m.id !== r.data.id && m.hash !== hash) await api.verwijder(m.id);
        zetMerkje({ id: r.data.id, hash });
      }
    }
    const lijst = await haalToestellen(hash);
    const dit = lijst?.find(x => x.isDitToestel);
    if (dit && (!m || m.id !== dit.id || m.hash !== hash)) zetMerkje({ id: dit.id, hash });
    if (actief.current) zetGecontroleerd(true);
  }, [api, toestel, opslag, account, haalToestellen, zetMerkje]);

  useEffect(() => {
    actief.current = true;
    return () => { actief.current = false; };
  }, []);

  useEffect(() => {
    if (!aan) return;
    void controleer();
    // Terug in de app: misschien is de toestemming intussen in de instellingen van de telefoon gewijzigd.
    // Mislukte de controle (geen verbinding), dan opnieuw bij terugkeren en zodra er weer verbinding is.
    let laatste = toestel.stand().toestemming;
    const opZicht = () => {
      if (document.visibilityState !== 'visible') return;
      const st = toestel.stand();
      zetBrowser(st);
      if (st.toestemming !== laatste || mislukt.current) { laatste = st.toestemming; void controleer(); }
    };
    const opOnline = () => { if (mislukt.current) void controleer(); };
    document.addEventListener('visibilitychange', opZicht);
    window.addEventListener('online', opOnline);
    return () => {
      document.removeEventListener('visibilitychange', opZicht);
      window.removeEventListener('online', opOnline);
    };
  }, [aan, controleer, toestel]);

  const metBezig = useCallback(async <T,>(werk: () => Promise<T>): Promise<T> => {
    zetBezig(true);
    try { return await werk(); } finally { if (actief.current) zetBezig(false); }
  }, []);

  const accountAan = useCallback(async () => {
    const v = vk.current;
    if (!v) return true;
    return v.voorkeuren.meldingen['meldingen.aan'] ? true : v.zet('meldingen.aan', true);
  }, []);

  const aanzetten = useCallback(async (inhoud: Inhoud): Promise<'aan' | 'geweigerd' | 'fout'> => {
    // Eerst de systeemvraag, zonder iets ervoor af te wachten: iOS staat die alleen toe binnen de tik.
    const vraag = toestel.vraagToestemming();
    zetBezig(true);
    try {
      const toestemming = await vraag;
      const st = toestel.stand();
      if (actief.current) zetBrowser(st);
      if (toestemming !== 'granted') return 'geweigerd';
      // Eerst de keuze vastleggen, ook "kort": dan is die expliciet gemaakt (ontwerp §5.3). Lukt dat niet, dan wordt er
      // niets geregistreerd: geen melding met een andere inhoud dan gekozen.
      const v = vk.current;
      if (v && !(await v.zet('meldingen.inhoud', inhoud))) return 'fout';
      const sub = await toestel.abonneer();
      if (!sub) return 'fout';
      const r = await api.registreer(sub, st.label, tijdzone());
      if (!r.ok) return 'fout';
      const hash = r.data.endpointHash || await endpointHash(sub.endpoint);
      zetMerkje({ id: r.data.id, hash });
      const lijst = await haalToestellen(hash);
      const dit = lijst?.find(t => t.isDitToestel);
      if (dit && !dit.enabled) {
        const z = await api.zetAan(dit.id, true);
        await haalToestellen(hash);
        if (!z.ok) return 'fout';
      }
      // Pas als dit toestel aan staat: meldingen.aan voor het account (zet anders ook andere toestellen weer aan).
      const accountOk = await accountAan();
      if (actief.current) zetOpnieuw(false);
      return accountOk ? 'aan' : 'fout';
    } finally {
      if (actief.current) zetBezig(false);
    }
  }, [toestel, api, haalToestellen, zetMerkje, accountAan]);

  const weerAan = useCallback(() => metBezig(async () => {
    if (!ditToestel) return false;
    if (!ditToestel.enabled) {
      const r = await api.zetAan(ditToestel.id, true);
      if (!r.ok) return false;
    }
    const ok = await accountAan();
    await haalToestellen(merkje?.hash ?? null);
    return ok;
  }), [metBezig, ditToestel, api, accountAan, haalToestellen, merkje]);

  const uitzetten = useCallback(() => metBezig(async () => {
    if (!ditToestel) return true;
    const r = await api.zetAan(ditToestel.id, false);
    await haalToestellen(merkje?.hash ?? null);
    return r.ok;
  }), [metBezig, ditToestel, api, haalToestellen, merkje]);

  const proefmelding = useCallback(async () => {
    const hash = merkje?.hash;
    if (!hash) return 'Zet eerst meldingen aan op dit toestel.';
    const r = await api.proefmelding(hash);
    if (r.ok) return 'Proefmelding verstuurd. Hij komt zo binnen.';
    if (r.fout.code === 'TPM01') return 'Je kunt één proefmelding per minuut sturen. Probeer het zo nog eens.';
    return r.fout.code === 'NETWERK' ? 'Niet verstuurd: geen verbinding.' : foutTekst(r.fout);
  }, [api, merkje]);

  const toestellen = useCallback(() => haalToestellen(merkje?.hash ?? null), [haalToestellen, merkje]);

  const zetToestel = useCallback(async (id: string, aanZetten: boolean) => {
    const r = await api.zetAan(id, aanZetten);
    await haalToestellen(merkje?.hash ?? null);
    return r.ok;
  }, [api, haalToestellen, merkje]);

  const verwijderToestel = useCallback(async (id: string) => {
    const r = await api.verwijder(id);
    if (!r.ok) return false;
    if (id === ditToestel?.id || id === merkje?.id) {
      await toestel.zegOp();
      zetMerkje(null);
    }
    await haalToestellen(null);
    return true;
  }, [api, ditToestel, merkje, toestel, zetMerkje, haalToestellen]);

  const afmelden = useCallback(async () => {
    const m = leesMerkje(opslag, account);
    const sub = await binnen(toestel.abonnement(), ZEG_OP_MS);
    // Eerst de server (unregister_push_device), hoogstens AFMELDEN_MS.
    let antwoord = false;
    let vanDitAccount = !!m;
    await binnen((async () => {
      let id = m?.id ?? null;
      if (sub) {
        const r = await api.toestellen(await endpointHash(sub.endpoint));
        const dit = r.ok ? r.data.find(t => t.isDitToestel) : undefined;
        if (dit) { id = dit.id; vanDitAccount = true; }
        antwoord = r.ok;
      }
      if (id) await api.verwijder(id);
    })(), AFMELDEN_MS);
    // Dan het abonnement op dit toestel, ook als de server niet (op tijd) antwoordde: na uitloggen mag hier geen
    // melding van dit account meer binnenkomen. Alleen een abonnement waarvan de server zeker weet dat het niet van dit
    // account is (en zonder merkje), blijft staan.
    if (sub && (vanDitAccount || !antwoord)) await binnen(toestel.zegOp(), ZEG_OP_MS);
    bewaarMerkje(opslag, account, null);
  }, [opslag, account, toestel, api]);

  const prefsAan = voorkeuren?.voorkeuren.meldingen['meldingen.aan'] ?? true;
  const stand: Stand = !browser.ondersteund ? (browser.beginscherm ? 'beginscherm' : 'niet-ondersteund')
    : browser.toestemming === 'denied' ? 'geweigerd'
      : !gecontroleerd ? 'laden'
        : opnieuw ? 'opnieuw'
          : browser.toestemming === 'granted' && ditToestel?.enabled && prefsAan ? 'aan' : 'uit';
  const zichtbaar = !!beschikbaar && beschikbaar.soorten.length > 0;
  const eerderAan = !!merkje || !!ditToestel || !prefsAan;
  const soorten = beschikbaar?.soorten;
  const heeft = useCallback((s: Soort) => !!soorten?.includes(s), [soorten]);

  return useMemo(() => (aan ? {
    beschikbaar, geladen, zichtbaar, heeft, stand, label: browser.label, ditToestel, aantalToestellen: aantal, eerderAan, bezig,
    aanzetten, weerAan, uitzetten, proefmelding, toestellen, zetToestel, verwijderToestel, afmelden,
  } : null), [aan, beschikbaar, geladen, zichtbaar, heeft, stand, browser.label, ditToestel, aantal, eerderAan, bezig,
    aanzetten, weerAan, uitzetten, proefmelding, toestellen, zetToestel, verwijderToestel, afmelden]);
}
