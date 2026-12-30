// Lokale Supabase-modus: dezelfde acties als de demo-store (store.ts), maar uitgevoerd via de sync-module.
// De schermen merken het verschil niet: ze lezen `staat.items` en roepen dezelfde acties aan.
//
// - Lezen: de items komen uit de toestand van de sync-module (wat RLS teruggeeft).
// - Schrijven: elke actie wordt één opdracht van de sync-module, met versiecontrole bij wijzigen en een
//   vaste opdracht-ID bij toevoegen. Conflicten, onbevestigde opdrachten en fouten meldt de sync-module
//   zelf (toestand.melding); hier komt alleen de "gelukt"-melding bij.
// - Het contract staat in acties.ts (KG-5E licht). Niet in deze modus: de demo-extra's (scenario's, alles vervangen).
//   "Ongedaan maken" alleen bij vakanties (verwijderen, overnemen, vinkjes opnieuw,
//   ontkoppelen): de sync-module geeft daarvoor terug wat nodig is (versie, ID's, vorige vinkjes).
import { useCallback, useMemo, useRef, useState } from 'react';
import type { BoodschapRij, EvenementItemRij, EvenementLijstRij, EvenementRij, NotitieKoppelingRij, NotitieRegelRij, NotitieRij, PakitemRij, PaklijstRij, PlanOnderdeelRij, PlanRij, Resultaat, TaakRij, VakantieKoppelingRij, VakantieRij } from '../../../../sync/thuisplanner-sync.js';
import { boodschappenMelding } from '../boodschappen';
import type { Acties, Bewaard, Opgeslagen, Staat } from '../acties';
import { MAX_REGELS } from '../notitie';
import type { Groep, Melding } from '../store';
import type { Afspraak, Boodschap, Datum, Evenement, EvenementItem, EvenementLijst, Huishouden, Item, NieuweNotitie, Notitie, NotitieDoel, NotitieKoppeling, NotitieRegel, PakDoel, Pakitem, Paklijst, Plan, PlanOnderdeel, Taak, TaakMoment, Vakantie, VakantieKoppeling } from '../types';
import { doelVan, doelVelden, groepNaam, paklijstNaamFout, zelfdeDoel } from '../vakantie';
import { uuidV4 } from '../../../../sync/thuisplanner-sync.js';
import { naarEvenement, naarEvenementItem, naarEvenementLijst, naarEvenementVelden, naarItems, naarNieuweAfspraak, naarNotities, naarOnderdeel, naarPaklijst, naarPlan, naarPlanVelden, naarTaakVelden, naarVakantieGegevens, VAN_MOMENT } from './omzetten';
import { maakVasteIds } from '../vaste-id';
import { zelfdeVelden } from './gelijk';
import type { Momentopname, Sessie } from './sessie';

/** Een keuze die de gebruiker moet maken (mogelijk dubbele toevoeging, zie de sync-module). */
export interface Keuze {
  tekst: string;
  opnieuw: () => void;
  nieuw: () => void;
}

/** Alleen online (Meer en de syncbalk): opdrachten van de sync-module op dit toestel. Geen domeinhandelingen. */
export interface LokaleExtra {
  opnieuwProberen: (id: string) => void;
  /** Een opdracht zonder bewaarde inhoud (P1) opnieuw invoeren, met dezelfde opdracht-ID. */
  herinvoeren: (id: string, item: Item, melding?: string) => Promise<boolean>;
  vergeten: (id: string) => void;
  syncMeldingWeg: () => void;
}

let meldingTeller = 0;

/**
 * Is de invoer veilig? Bevestigd door de server, of met een vaste UUID op dit toestel vastgelegd (onzeker, bewaard na een
 * verlopen sessie, of dezelfde toevoeging stond al klaar). Anders (offline, of de server weigerde) is er zeker niets
 * opgeslagen: dan moet de invoer blijven staan, en kan opnieuw proberen niets dubbel maken.
 */
const veilig = (r: Resultaat | undefined) => !!r && (r.ok || !!r.vervallen || !!r.mogelijkDubbel || (!!r.id && (!!r.onzeker || !!r.geweigerd)));

export function useLokaleStaat(sessie: Sessie, snap: Momentopname, vandaag: Datum, huishouden?: Huishouden) {
  const toestand = snap.toestand;
  const items = useMemo<Item[]>(() => (toestand ? naarItems(toestand) : []), [toestand]);
  const vak = useMemo(() => (toestand ? naarVakantieGegevens(toestand) : { vakanties: [], pakitems: [], paklijsten: [], koppelingen: [] }), [toestand]);
  // Wat "Ongedaan maken" bij de huidige melding terugdraait (alleen vakantiehandelingen).
  const terug = useRef<(() => void) | null>(null);
  const hhRef = useRef(huishouden);
  // Een nieuwe notitie die niet helemaal is opgeslagen: dezelfde invoer opnieuw gebruikt dezelfde UUID's (niets dubbel).
  // Losse regels die niet zeker zijn opgeslagen: dezelfde invoer opnieuw gebruikt dezelfde UUID's, tot de uitkomst bevestigd is.
  const onafRegels = useRef(new Map<string, string[][]>());
  const onafNotitie = useRef(new Map<string, { id: string; regels: string[]; koppeling: string }>());
  // Een plan, onderdeel, evenement, lijst of item waarvan niet zeker is of het is opgeslagen, houdt bij opnieuw proberen zijn
  // UUID (lib/vaste-id.ts).
  const [vasteIds] = useState(maakVasteIds);
  hhRef.current = huishouden;
  const [weggeklikt, zetWeggeklikt] = useState<Set<string>>(new Set());
  const [melding, zetMelding] = useState<Melding | null>(null);
  const [keuze, zetKeuze] = useState<Keuze | null>(null);
  // Afvinken legt de dag vast die de app als "vandaag" toont (ook met de testklok ?nu=), niet de UTC-datum.
  // Via een ref, zodat de acties niet bij elke dagwissel opnieuw worden gemaakt.
  const vandaagRef = useRef(vandaag);
  vandaagRef.current = vandaag;

  const meld = useCallback((tekst: string) => { terug.current = null; zetMelding({ id: ++meldingTeller, tekst, ongedaan: false }); }, []);
  const meldMetTerug = useCallback((tekst: string, f: () => void) => { terug.current = f; zetMelding({ id: ++meldingTeller, tekst, ongedaan: true }); }, []);
  const rij = useCallback(<T extends { id: string }>(lijst: T[] | undefined, id: string) => lijst?.find(x => x.id === id), []);

  // Na een actie: gelukt → onze melding; mogelijk dubbel → een keuze; anders meldt de sync-module het.
  const na = useCallback(async (p: Promise<Resultaat> | undefined, gelukt?: string, herhaal?: (bewustNieuw: boolean) => void): Promise<Opgeslagen> => {
    if (!p) return 'fout';
    const r = await p;
    if (r.ok) { if (gelukt) meld(gelukt); return 'ok'; }
    if (r.mogelijkDubbel && herhaal) {
      const id = r.mogelijkDubbel;
      zetKeuze({
        tekst: r.melding?.tekst ?? 'Dit staat al klaar maar is nog niet bevestigd.',
        opnieuw: () => { zetKeuze(null); void sessie.acties?.opnieuwProberen(id); },
        nieuw: () => { zetKeuze(null); herhaal(true); },
      });
    }
    return r.melding?.soort === 'conflict' ? 'conflict' : 'fout';
  }, [meld, sessie]);

  // Hetzelfde contract als de demo (acties.ts); geen scenario's en geen "alles vervangen" online.
  const acties = useMemo((): Acties & LokaleExtra & { ongedaan: () => void } => {
    const a = () => sessie.acties;
    const t = () => sessie.syncObject?.toestand;
    const hh = (): Huishouden => hhRef.current ?? { naam: '', ik: '', leden: [] };
    const lijsten = (): Paklijst[] => (t()?.paklijsten ?? []).map(naarPaklijst).filter((l): l is Paklijst => l !== null);

    const voegToe = async (item: Item, melding?: string, bewustNieuw = false): Promise<boolean> => {
      let p: Promise<Resultaat> | undefined;
      if (item.soort === 'afspraak') p = a()?.afspraakBewaren(naarNieuweAfspraak(item, null), { bewustNieuw });
      else if (item.soort === 'taak') {
        const { title, ...velden } = naarTaakVelden(item);
        p = a()?.taakToevoegen(title, velden, { bewustNieuw });
      } else p = a()?.boodschapToevoegen(item.naam, { bewustNieuw });
      const r = await p;
      void na(r && Promise.resolve(r), melding, b => void voegToe(item, melding, b));
      return veilig(r);
    };

    const notitieRij = (id: string) => rij<NotitieRij>(t()?.notities, id);
    const regelRij = (id: string) => rij<NotitieRegelRij>(t()?.notitieRegels, id);
    const notitieDoelVelden = (doel: NotitieDoel) => (doel.soort === 'vakantie' ? { target: 'trip' as const, trip_id: doel.id }
      : doel.soort === 'plan' ? { target: 'plan' as const, plan_id: doel.id } : { target: 'shopping' as const });
    const regelsErbij = async (notitieId: string, namen: string[], ids?: string[]): Promise<boolean> => {
      const poging = `${notitieId}\n${namen.join('\n')}`;
      // De UUID's van een eerdere, mislukte poging. Een poging die nog loopt staat er niet bij: bewust twee keer dezelfde
      // regel toevoegen blijft twee (zoals lib/vaste-id.ts). Mislukken er twee, dan houdt elk haar eigen UUID's.
      const wachtend = onafRegels.current.get(poging) ?? [];
      const vast = ids ?? wachtend.shift() ?? namen.map(() => uuidV4());
      const mislukt = () => { if (!ids) onafRegels.current.set(poging, [...(onafRegels.current.get(poging) ?? []), vast]); return false; };
      const eigen = (t()?.notitieRegels ?? []).filter(r => r.note_id === notitieId);
      const basis = Math.max(0, ...eigen.map(r => r.position));
      // Ook wat dit toestel al kent gaat bij opnieuw proberen mee: alleen de server weet of het er nog staat.
      const nieuw = namen.map((name, i) => ({ id: vast[i] ?? uuidV4(), name, position: basis + i + 1 }));
      if (!nieuw.length) return true;
      if (nieuw.filter(x => !eigen.some(r => r.id === x.id)).length > MAX_REGELS - eigen.length) { meld(`Een notitie heeft hoogstens ${MAX_REGELS} regels.`); return mislukt(); }
      let r = await a()?.regelsToevoegen(notitieId, nieuw);
      if (r?.verwijderd) {
        // Opgeslagen bij een eerdere poging en intussen verwijderd: alleen die regels opnieuw, onder een nieuwe UUID.
        const over = nieuw.filter(x => r?.ids?.includes(x.id)).map(x => {
          const id = uuidV4();
          vast[vast.indexOf(x.id)] = id;   // ook voor een volgende poging
          return { ...x, id };
        });
        r = await a()?.regelsToevoegen(notitieId, over);
      }
      return r?.ok ? true : mislukt();
    };
    /**
     * Na een versieconflict: staat op de server precies wat je probeerde op te slaan (je eigen eerdere poging, waarvan het
     * antwoord wegviel), dan is het gelukt. Eerst opnieuw ophalen, dan vergelijken (lib/lokaal/gelijk.ts); de app gaat verder
     * met de serverversie. Wijkt één veld af of is het intussen verwijderd, dan blijft het conflict en wordt niets overschreven.
     * Een ander veld dat iemand intussen wijzigde, blijft staan: er wordt niets verstuurd.
     */
    const alOpServer = async (uit: Opgeslagen, zoek: () => object | undefined, velden: Record<string, unknown>, gelukt?: string,
      boven?: number): Promise<Opgeslagen> => {
      if (uit !== 'conflict') return uit;
      // Alleen vergelijken met wat een geslaagde ophaalronde nu brengt: vernieuw() vangt een mislukte ronde zelf af, en dan
      // staat er nog de oude (of je eigen optimistische) stand. Die zegt niets over de server.
      const sync = sessie.syncObject;
      const voor = sync?.toestand.laatstOpgehaald ?? null;
      await sync?.vernieuw?.();
      const opgehaald = sync?.toestand.laatstOpgehaald ?? null;
      if (!opgehaald || opgehaald === voor) return uit;
      const r = zoek() as Record<string, unknown> | undefined;
      if (!r || r.deleted_at || !zelfdeVelden(velden, r)) return uit;
      // Het conflict zei: de server is verder dan jouw versie. Toont de rij die versie nog, dan is ze niet vers.
      if (boven !== undefined && !(Number(r.version) > boven)) return uit;
      a()?.meldingWeg?.();
      if (gelukt) meld(gelukt);
      return 'ok';
    };
    const zonder = <T extends object>(o: T, ...weg: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !weg.includes(k)));

    return {
      toevoegen: async (nieuw: Item[], melding?: string) => {
        const veiligOp = await Promise.all(nieuw.map(i => voegToe(i, melding)));
        return nieuw.filter((_, k) => !veiligOp[k]);
      },
      // De versie van het item is die van het moment waarop het venster openging: wijzigde iemand anders het intussen, dan
      // weigert de server (conflict) en blijft het venster open met de invoer (P1, review PR #54).
      bijwerken: async (item: Item, melding?: string): Promise<Opgeslagen> => {
        const versie = item.versie;
        if (item.soort === 'afspraak') {
          const n = naarNieuweAfspraak(item, versie ?? 0);
          return alOpServer(await na(a()?.afspraakBewaren(n), melding), () => rij(t()?.afspraken, item.id), zonder(n, 'id', 'version'), melding, versie);
        }
        if (item.soort === 'taak') {
          const r = rij<TaakRij>(t()?.taken, item.id);
          if (!r) return 'fout';
          // De status uit het detailvenster (Afgerond, Bezig, Te doen; P2, review PR #54): afgerond is done_on (met wie het
          // afrondde), in dezelfde wijziging als de rest. Weer open: done_on leeg. Bezig staat in naarTaakVelden.
          const afgerondNu = !!r.done_on, afgerond = item.klaar;
          const status = afgerondNu === afgerond ? {} : afgerond
            ? { done_on: item.klaarOp ?? vandaagRef.current, done_by_member_id: hhRef.current?.ik || null }
            : { done_on: null, done_by_member_id: null };
          // P7c: de afwijking (trip_visibility) alleen als die echt anders is dan op de server: een patch stuurt alleen wat wijzigt.
          const { trip_visibility, ...velden } = naarTaakVelden(item);
          const zicht = trip_visibility !== undefined && trip_visibility !== (r.trip_visibility ?? null) ? { trip_visibility } : {};
          const alles = { ...velden, ...zicht, ...status };
          const uit = await alOpServer(await na(a()?.taakBijwerken(r, alles, versie), melding), () => rij(t()?.taken, item.id), alles, melding, versie);
          // Een taak van een afgerond plan weer openzetten: dan is het plan niet meer af (zoals bij afvinken).
          const plan = uit === 'ok' && afgerondNu && !afgerond && r.plan_id ? rij<PlanRij>(t()?.plannen, r.plan_id) : undefined;
          if (plan?.closed_on) void a()?.planBijwerken(plan, { closed_on: null });
          return uit;
        }
        const r = rij(t()?.boodschappen, item.id);
        return r ? alOpServer(await na(a()?.boodschapHernoemen(r, item.naam, versie), melding), () => rij(t()?.boodschappen, item.id), { name: item.naam }, melding, versie) : 'fout';
      },
      wissel: (id: string, melding?: string) => {
        const taak = rij<TaakRij>(t()?.taken, id);
        if (taak) {
          void na(a()?.taakAfvinken(taak, vandaagRef.current), melding);
          // Een taak van een afgerond plan weer openzetten: dan is het plan niet meer af (zoals de demo).
          const plan = taak.done_on && taak.plan_id ? rij<PlanRij>(t()?.plannen, taak.plan_id) : undefined;
          if (plan?.closed_on) void a()?.planBijwerken(plan, { closed_on: null });
          return;
        }
        const b = rij<BoodschapRij>(t()?.boodschappen, id);
        if (b) void na(a()?.boodschapAfvinken(b), melding);
      },
      verwijder: (ids: string[], melding?: string) => {
        void (async () => {
          let alles = true;
          for (const id of ids) {
            const taak = rij(t()?.taken, id);
            const b = rij(t()?.boodschappen, id);
            const af = rij(t()?.afspraken, id);
            const r = taak ? await a()?.taakVerwijderen(taak) : b ? await a()?.boodschapVerwijderen(b)
              : af ? await a()?.afspraakVerwijderen(af) : undefined;
            if (r && !r.ok) alles = false;
          }
          if (alles && melding) meld(melding);
        })();
      },
      voegBoodschappenToe: (namen: string[], vakantieId?: string, gekozen?: boolean) => {
        return (async () => {
          const niet: string[] = [];
          const uitkomst = { nieuw: [] as string[], alOpLijst: [] as string[], terug: [] as string[], naarNu: [] as string[] };
          // Vanuit een vakantie standaard bij "Later nodig" (de sync-module geeft p_later mee; zelfde regels als de demo).
          const later = gekozen ?? !!vakantieId;
          const opties = vakantieId || gekozen !== undefined ? { ...(vakantieId ? { vakantie: vakantieId } : {}), ...(gekozen !== undefined ? { later: gekozen } : {}) } : undefined;
          for (const naam of namen) {
            // Stond hij bij "Later nodig" en voeg je hem op de gewone lijst toe, dan zet de server hem op "Nu te kopen".
            const wasLater = !later && !!t()?.boodschappen.some(b => b.deferred && !b.checked_at && b.name?.trim().toLocaleLowerCase('nl') === naam.trim().toLocaleLowerCase('nl'));
            const r = await a()?.boodschapToevoegen(naam, opties);
            if (!veilig(r)) niet.push(naam);
            if (!r) continue;
            if (!r.ok) { if (r.mogelijkDubbel) void na(Promise.resolve(r), undefined, () => void a()?.boodschapToevoegen(naam, { ...opties, bewustNieuw: true })); continue; }
            const rijen = (r.data as { name: string; outcome: string }[] | undefined) ?? [];
            for (const x of rijen) {
              if (x.outcome === 'terug') uitkomst.terug.push(x.name);
              else if (x.outcome === 'al_op_lijst') (wasLater ? uitkomst.naarNu : uitkomst.alOpLijst).push(x.name);
              else uitkomst.nieuw.push(x.name);
            }
          }
          if (uitkomst.nieuw.length + uitkomst.alOpLijst.length + uitkomst.terug.length + uitkomst.naarNu.length) meld(boodschappenMelding(uitkomst, later));
          return niet;
        })();
      },
      wijzigVoorkomen: async (reeksId: string, datum: Datum, afspraak: Afspraak, melding?: string): Promise<Opgeslagen> => {
        const n = naarNieuweAfspraak(afspraak, null);
        const uit = await na(a()?.afspraakVoorkomenWijzigen(reeksId, datum, { ...n, id: undefined }), melding);
        // Opnieuw proberen na een weggevallen antwoord: de database weigert een tweede wijziging van hetzelfde voorkomen (er komt
        // dus niets dubbel). Staat het losse voorkomen er al precies zo, dan was het je eigen eerste poging.
        if (uit === 'ok') return uit;
        const al = await alOpServer('conflict', () => t()?.afspraken.find(x => x.series_id === reeksId && x.original_date === datum),
          zonder(n, 'id', 'version', 'visibility', 'recurrence_freq', 'recurrence_until'), melding);
        return al === 'ok' ? al : uit;
      },
      verwijderVoorkomen: (reeksId: string, datum: Datum, melding?: string) => {
        void na(a()?.afspraakVoorkomenVerwijderen(reeksId, datum), melding);
      },
      verwijderReeks: (reeksId: string, melding?: string) => {
        const r = rij(t()?.afspraken, reeksId);
        if (r) void na(a()?.afspraakVerwijderen(r), melding);
      },
      ongedaan: () => { const f = terug.current; terug.current = null; zetMelding(null); f?.(); },
      wegklikken: (id: string) => zetWeggeklikt(w => new Set([...w, id])),
      meld,
      meldingWeg: (id: number) => zetMelding(m => (m?.id === id ? null : m)),
      opnieuwProberen: (id: string) => { void na(a()?.opnieuwProberen(id), 'Opnieuw verstuurd'); },
      // Zelfde opdracht-ID als de oorspronkelijke toevoeging (P1: de inhoud stond niet op dit toestel): de sync-module
      // zet de inhoud op die opdracht en verstuurt hem opnieuw. Staat hij intussen al op de server, dan blijft het bij
      // die ene afspraak, taak of boodschap.
      herinvoeren: async (id: string, item: Item, melding?: string): Promise<boolean> => {
        let p: Promise<Resultaat> | undefined;
        if (item.soort === 'afspraak') p = a()?.opnieuwInvoeren(id, { soort: 'afspraak', afspraak: { ...naarNieuweAfspraak(item, null), id } });
        else if (item.soort === 'taak') {
          const { title, ...velden } = naarTaakVelden(item);
          p = a()?.opnieuwInvoeren(id, { soort: 'taak', titel: title, velden });
        } else p = a()?.opnieuwInvoeren(id, { soort: 'boodschap', naam: item.naam });
        const r = await p;
        void na(r && Promise.resolve(r), melding);
        return veilig(r);
      },
      vergeten: (id: string) => { if (sessie.syncObject?.vergeten(id)) meld('Van dit toestel gehaald'); },
      syncMeldingWeg: () => a()?.meldingWeg(),

      // ---- Vakanties (F8): de acties van de sync-module (docs/thuisplanner-vakanties.md §14) ----
      vakantieToevoegen: async (v: Omit<Vakantie, 'id'>): Promise<string | null> => {
        const r = await a()?.vakantieToevoegen({ name: v.naam, start_date: v.vertrek, end_date: v.terug, destination: v.bestemming ?? null, notes: v.notities ?? null });
        if (!r) return null;
        if (r.ok) meld(`${v.naam} toegevoegd`);
        // Ook onzeker of geweigerd: de vakantie staat (niet bevestigd) in de lijst, onder deze UUID. Stond dezelfde er al
        // onbevestigd, dan die. Null = niets bewaard: het venster blijft open met je invoer.
        return r.ok || r.onzeker || r.geweigerd ? r.id ?? null : r.mogelijkDubbel ?? null;
      },
      vakantieBijwerken: async (v: Vakantie, melding?: string): Promise<Opgeslagen> => {
        const r = rij<VakantieRij>(t()?.vakanties, v.id);
        // P7c: task_visibility alleen als die echt anders is dan op de server (een patch stuurt alleen wat wijzigt).
        const zicht = v.takenInAgenda !== undefined && VAN_MOMENT[v.takenInAgenda] !== r?.task_visibility ? { task_visibility: VAN_MOMENT[v.takenInAgenda] } : {};
        return r ? na(a()?.vakantieBijwerken(r, { name: v.naam, start_date: v.vertrek, end_date: v.terug,
          destination: v.bestemming ?? null, notes: v.notities ?? null, ...zicht }, v.versie), melding) : 'fout';
      },
      vakantieVerwijderen: (v: Vakantie) => {
        const r = rij<VakantieRij>(t()?.vakanties, v.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.vakantieVerwijderen(r);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${v.naam} verwijderd`, () => { void na(a()?.vakantieHerstellen(r, versie), `${v.naam} teruggezet`); });
        })();
      },
      pakitemToevoegen: async (vakantieId: string, doel: PakDoel, naam: string): Promise<boolean> => {
        const schoon = naam.trim().replace(/\s+/g, ' ');
        const { lid, lijst } = doelVelden(doel);
        const opties = lijst ? { lijst } : undefined;
        const r = await a()?.pakitemToevoegen(vakantieId, lid, schoon, opties);
        // Staat al op die lijst: er gaat niets verloren.
        if (r && !r.ok && r.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Staat al op de lijst van ${groepNaam(hh(), doel, lijsten())}`); return true; }
        if (r && !r.ok && r.mogelijkDubbel) void na(Promise.resolve(r), undefined, () => void a()?.pakitemToevoegen(vakantieId, lid, schoon, { ...opties, bewustNieuw: true }));
        return veilig(r);
      },
      pakitemWissel: (p: Pakitem) => {
        const r = rij<PakitemRij>(t()?.pakitems, p.id);
        if (r) void na(a()?.pakitemAfvinken(r));
      },
      pakitemBijwerken: async (p: Pakitem, w: { naam?: string; doel?: PakDoel }): Promise<Opgeslagen> => {
        const r = rij<PakitemRij>(t()?.pakitems, p.id);
        if (!r) return 'fout';
        const naam = w.naam !== undefined ? w.naam.trim().replace(/\s+/g, ' ') : undefined;
        const v = w.doel !== undefined ? doelVelden(w.doel) : undefined;
        const velden = { ...(naam !== undefined ? { name: naam } : {}), ...(v ? { member_id: v.lid, list_id: v.lijst } : {}) };
        const u = await a()?.pakitemBijwerken(r, velden, p.versie);
        const doel = w.doel !== undefined ? w.doel : doelVan(p);
        const gelukt = w.doel !== undefined && !zelfdeDoel(w.doel, doelVan(p)) ? `${naam ?? p.naam} staat nu bij ${groepNaam(hh(), doel, lijsten())}` : `${naam ?? p.naam} aangepast`;
        if (u?.ok) { meld(gelukt); return 'ok'; }
        if (u?.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Staat al op de lijst van ${groepNaam(hh(), doel, lijsten())}`); return 'fout'; }
        return alOpServer(u?.melding?.soort === 'conflict' ? 'conflict' : 'fout', () => rij(t()?.pakitems, p.id), velden, gelukt, p.versie);
      },
      pakitemVerwijderen: (p: Pakitem) => {
        const r = rij<PakitemRij>(t()?.pakitems, p.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.pakitemVerwijderen(r);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${p.naam} verwijderd`, () => {
            void (async () => {
              const h = await a()?.pakitemHerstellen(r, versie);
              // U1: intussen staat er al een gelijk item.
              if (h && !h.ok && h.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Staat al op de lijst van ${groepNaam(hh(), doelVan(p), lijsten())}`); }
              else if (h?.ok) meld(`${p.naam} teruggezet`);
            })();
          });
        })();
      },
      paklijstOvernemen: (van: string, naar: string, groep: Groep, gekozen?: string[]) => {
        void (async () => {
          // Eén lid, Gezamenlijk of iedereen (met de gekozen extra lijsten); één extra lijst = iedereen zonder leden kan
          // de server niet, dus die keuze biedt het scherm niet aan.
          const lid = groep === 'iedereen' || groep === null || typeof groep === 'object' ? null : groep;
          const o = { van, naar, lid, gezamenlijk: groep === null, lijsten: groep === 'iedereen' ? gekozen ?? [] : [] };
          let r = await a()?.paklijstOvernemen(o);
          // Onzeker (antwoord verloren): één keer dezelfde opdracht opnieuw; die geeft dezelfde items (U2).
          if (r && !r.ok && r.melding?.soort === 'onzeker') r = await a()?.paklijstOvernemen({ ...o, opdracht: r.opdracht });
          if (!r?.ok) return;
          if (!r.items?.length) { meld('Alles stond er al'); return; }
          // Het aantal van de server (de API geeft hoogstens 1000 items terug; review V-04).
          const n = r.aantal ?? r.items.length;
          const tekst = `${n} ${n === 1 ? 'item' : 'items'} overgenomen`;
          const overname = r.overname;
          // Zonder overname (het aanmaakmoment was niet op te vragen) kan ongedaan maken niet veilig: alleen de melding.
          if (!overname) { meld(tekst); return; }
          meldMetTerug(tekst, () => {
            void (async () => {
              const u = await a()?.overnemenOngedaanMaken(overname, r.nieuweLijsten ?? []);
              if (u?.ok && !u.gebleven) meld('Teruggezet');
            })();
          });
        })();
      },
      vinkjesOpnieuw: (vakantieId: string, groep: Groep) => {
        void (async () => {
          const r = await a()?.vinkjesOpnieuw(vakantieId, groep);
          if (!r?.ok) return;
          const lijst = r.terug ?? [];
          if (!lijst.length) { meld('Er stond nog niets afgevinkt'); return; }
          meldMetTerug(`${lijst.length} ${lijst.length === 1 ? 'vinkje' : 'vinkjes'} weggehaald`, () => {
            void (async () => { const u = await a()?.vinkjesTerugzetten(vakantieId, lijst); if (u?.ok && !u.overgeslagen) meld('Teruggezet'); })();
          });
        })();
      },
      // ---- Extra inpaklijsten (§20) ----
      paklijstToevoegen: async (vakantieId: string, naam: string): Promise<string | null> => {
        const schoon = naam.trim().replace(/\s+/g, ' ');
        const fout = hh() ? paklijstNaamFout(schoon, hh()!, lijsten(), vakantieId) : null;
        if (fout) { meld(fout); return null; }
        const r = await a()?.paklijstToevoegen(vakantieId, schoon);
        if (r?.ok || r?.onzeker || r?.geweigerd) return r.id ?? null;
        if (r?.mogelijkDubbel) { void na(Promise.resolve(r), undefined, () => void a()?.paklijstToevoegen(vakantieId, schoon, { bewustNieuw: true })); return r.mogelijkDubbel; }
        if (r?.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Er is al een lijst "${schoon}".`); }
        else if (r?.melding?.soort === 'ongeldig') { a()?.meldingWeg(); meld('Die naam hoort al bij iemand uit het huishouden of bij Gezamenlijk.'); }
        return null;
      },
      paklijstHernoemen: async (l: Paklijst, naam: string): Promise<Opgeslagen> => {
        const r = rij<PaklijstRij>(t()?.paklijsten, l.id);
        if (!r) return 'fout';
        const schoon = naam.trim().replace(/\s+/g, ' ');
        const fout = hh() ? paklijstNaamFout(schoon, hh()!, lijsten(), l.vakantieId, l.id) : null;
        if (fout) { meld(fout); return 'fout'; }
        const u = await a()?.paklijstHernoemen(r, schoon, l.versie);
        if (u?.ok) { meld(`Lijst heet nu ${schoon}`); return 'ok'; }
        if (u?.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Er is al een lijst "${schoon}".`); return 'fout'; }
        if (u?.melding?.soort === 'ongeldig') { a()?.meldingWeg(); meld('Die naam hoort al bij iemand uit het huishouden of bij Gezamenlijk.'); return 'fout'; }
        return alOpServer(u?.melding?.soort === 'conflict' ? 'conflict' : 'fout', () => rij(t()?.paklijsten, l.id), { name: schoon }, `Lijst heet nu ${schoon}`, l.versie);
      },
      paklijstVerwijderen: (l: Paklijst) => {
        const r = rij<PaklijstRij>(t()?.paklijsten, l.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.paklijstVerwijderen(r);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${l.naam} verwijderd`, () => {
            void (async () => {
              const h = await a()?.paklijstHerstellen(r, versie);
              if (h?.ok) meld(`${l.naam} teruggezet`);
              else if (h?.melding?.soort === 'dubbel') { a()?.meldingWeg(); meld(`Er is intussen al een lijst "${l.naam}".`); }
            })();
          });
        })();
      },
      boodschapOntkoppelen: (k: VakantieKoppeling, naam: string) => {
        const r = rij<VakantieKoppelingRij>(t()?.vakantieKoppelingen, k.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.boodschapOntkoppelen(r);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${naam} niet meer voor deze vakantie`, () => { void na(a()?.boodschapKoppelingHerstellen(r, versie), 'Teruggezet'); });
        })();
      },
      // Tussen "Nu te kopen" en "Later nodig": dezelfde boodschap; ongedaan maken zet hem terug (met de nieuwe versie).
      boodschapLater: (b: Boodschap, later: boolean) => {
        const r = rij<BoodschapRij>(t()?.boodschappen, b.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.boodschapLater(r, later);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) {
            meldMetTerug(later ? `${b.naam} bij Later nodig` : `${b.naam} nu te kopen`,
              () => { void na(a()?.boodschapLater({ ...r, deferred: later }, !later, versie), 'Teruggezet'); });
          }
        })();
      },
      vakantieOpenen: (id: string) => a()?.vakantieOpenen(id) ?? Promise.resolve(),
      vakantieSluiten: (id: string) => { a()?.vakantieSluiten(id); },
      // P7c (B3): één schrijfactie op de vakantie; "Ongedaan maken" is één schrijfactie terug, met de nieuwe versie.
      vakantieStandaardZetten: (v: Vakantie, moment: TaakMoment, melding: string) => {
        const r = rij<VakantieRij>(t()?.vakanties, v.id);
        if (!r) return;
        const vorige = r.task_visibility ?? 'immediately', nieuw = VAN_MOMENT[moment];
        if (vorige === nieuw) return;
        void (async () => {
          const u = await a()?.vakantieBijwerken(r, { task_visibility: nieuw });
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) {
            meldMetTerug(melding, () => { void na(a()?.vakantieBijwerken({ ...r, task_visibility: nieuw, version: versie }, { task_visibility: vorige }), 'Teruggezet'); });
          }
        })();
      },
      // P7c (B3): een schrijfactie per taak, met de bestaande versiecontrole. Een conflict laat die taak ongemoeid.
      takenOpStandaardZetten: (taken: Taak[], melding: string) => {
        void (async () => {
          let overgeslagen = 0;
          for (const taak of taken) {
            const r = rij<TaakRij>(t()?.taken, taak.id);
            if (!r || r.trip_visibility == null) continue;
            const u = await a()?.taakBijwerken(r, { trip_visibility: null }, taak.versie ?? r.version);
            if (!u?.ok) overgeslagen++;
          }
          meld(!overgeslagen ? melding : overgeslagen === 1
            ? '1 voorbereiding bleef zoals ze was, omdat iemand haar intussen had aangepast.'
            : `${overgeslagen} voorbereidingen bleven zoals ze waren, omdat iemand ze intussen had aangepast.`);
        })();
      },
      // ---- Plannen (besluit 18): de acties van de sync-module (optie plannen). De taken van een plan zijn gewone taken
      // (toevoegen, bijwerken, wissel); alleen het plan en zijn onderdelen hebben eigen handelingen. ----
      planToevoegen: async (p: Omit<Plan, 'id'>): Promise<string | null> => {
        const velden = naarPlanVelden(p);
        const { id, r } = await vasteIds.met([hh().ik, 'plan', velden], vast => a()?.planToevoegen(vast, velden));
        if (!r?.ok) return null;
        meld(`${p.titel} toegevoegd`);
        return id;
      },
      planBijwerken: async (p: Plan, melding?: string): Promise<Opgeslagen> => {
        const r = rij<PlanRij>(t()?.plannen, p.id);
        return r ? na(a()?.planBijwerken(r, naarPlanVelden(p), p.versie), melding) : 'fout';
      },
      // Verwijderen (met of zonder taken) in één transactie op de server; ongedaan maken zet precies dat terug.
      planVerwijderen: (p: Plan, metTaken: boolean) => {
        const r = rij<PlanRij>(t()?.plannen, p.id);
        if (!r) return;
        // Zonder taken: welke taken (met onderdeel) losgemaakt worden, zodat ongedaan maken ze terug in het plan zet (zoals de demo).
        const los = metTaken ? [] : (t()?.taken ?? []).filter(x => x.plan_id === p.id).map(x => ({ id: x.id, sectie: x.plan_section_id ?? null }));
        void (async () => {
          const u = await a()?.planVerwijderen(r, metTaken);
          if (u?.ok) vasteIds.vergeet(p.id);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${p.titel} verwijderd`, () => {
            void (async () => {
              const h = await a()?.planHerstellen(r, versie);
              if (!h?.ok) return;
              await sessie.syncObject?.vernieuw();
              for (const x of los) {
                const tr = rij<TaakRij>(t()?.taken, x.id);
                if (tr && !tr.plan_id) await a()?.taakBijwerken(tr, { plan_id: p.id, plan_section_id: x.sectie });
              }
              meld(`${p.titel} teruggezet`);
            })();
          });
        })();
      },
      onderdeelToevoegen: async (planId: string, naam: string): Promise<string | null> => {
        const position = Math.max(0, ...(t()?.planOnderdelen ?? []).filter(o => o.plan_id === planId).map(o => o.position)) + 1;
        const velden = { plan_id: planId, name: naam };   // zonder de plek: die kan intussen schuiven
        const { id, r } = await vasteIds.met([hh().ik, 'onderdeel', velden], vast => a()?.onderdeelToevoegen(vast, { ...velden, position }));
        if (!r?.ok) return null;
        meld(`${naam} toegevoegd`);
        return id;
      },
      onderdeelHernoemen: async (o: PlanOnderdeel, naam: string): Promise<Opgeslagen> => {
        const r = rij<PlanOnderdeelRij>(t()?.planOnderdelen, o.id);
        return r ? na(a()?.onderdeelBijwerken(r, { name: naam }, o.versie), `Onderdeel heet nu ${naam}`) : 'fout';
      },
      // Verplaatsen: de plek ruilen met de buur (twee wijzigingen, elk met versiecontrole).
      onderdeelVerplaatsen: (o: PlanOnderdeel, richting: -1 | 1) => {
        const rijen = (t()?.planOnderdelen ?? []).filter(x => x.plan_id === o.planId).sort((x, y) => x.position - y.position);
        const i = rijen.findIndex(x => x.id === o.id), buur = rijen[i + richting], deze = rijen[i];
        if (!deze || !buur) return;
        const [p1, p2] = deze.position === buur.position ? [i + 1 + richting, i + 1] : [buur.position, deze.position];
        void (async () => {
          const u = await a()?.onderdeelBijwerken(deze, { position: p1 });
          if (u?.ok) await a()?.onderdeelBijwerken(buur, { position: p2 });
        })();
      },
      onderdeelVerwijderen: (o: PlanOnderdeel) => {
        const r = rij<PlanOnderdeelRij>(t()?.planOnderdelen, o.id);
        if (r) void na(a()?.onderdeelVerwijderen(r), `${o.naam} verwijderd`).then(u => { if (u === 'ok') vasteIds.vergeet(o.id); });
      },

      // ---- Evenementen V1 (optie evenementen; migratie 20261211120000). Elk item is een eigen rij: twee mensen die
      // tegelijk afvinken raken elkaar niet. Naam, datum en deadline met versiecontrole. Verwijderen is deleted_at;
      // "Ongedaan maken" zet het (met de versie van de server) weer leeg, dan komen lijsten en items mee terug. ----
      evenementToevoegen: async (e: Omit<Evenement, 'id'>): Promise<string | null> => {
        const velden = naarEvenementVelden(e);
        const { id, r } = await vasteIds.met([hh().ik, 'evenement', velden], vast => a()?.evenementToevoegen(vast, velden));
        if (!r?.ok) return null;
        meld(`${e.naam} toegevoegd`);
        return id;
      },
      evenementBijwerken: async (e: Evenement, melding?: string): Promise<Opgeslagen> => {
        const r = rij<EvenementRij>(t()?.evenementen, e.id);
        return r ? na(a()?.evenementBijwerken(r, naarEvenementVelden(e), e.versie), melding) : 'fout';
      },
      evenementArchiveren: (e: Evenement, archief: boolean) => {
        const r = rij<EvenementRij>(t()?.evenementen, e.id);
        if (!r) return;
        const was = r.archived_on;
        void (async () => {
          const u = await a()?.evenementBijwerken(r, { archived_on: archief ? vandaagRef.current : null });
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (!u?.ok || versie == null) return;
          meldMetTerug(archief ? `${e.naam} gearchiveerd` : `${e.naam} staat weer bij de evenementen`, () => {
            const nu = rij<EvenementRij>(t()?.evenementen, e.id) ?? r;
            void na(a()?.evenementBijwerken(nu, { archived_on: was }, versie));
          });
        })();
      },
      evenementVerwijderen: (e: Evenement) => {
        const r = rij<EvenementRij>(t()?.evenementen, e.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.evenementBijwerken(r, { deleted_at: new Date().toISOString() });
          if (u?.ok) vasteIds.vergeet(e.id);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${e.naam} verwijderd`, () => {
            void (async () => {
              const h = await a()?.evenementBijwerken(r, { deleted_at: null }, versie);
              if (!h?.ok) return;
              // De lijsten en items stonden niet meer op dit toestel: opnieuw ophalen.
              await sessie.syncObject?.vernieuw();
              meld(`${e.naam} teruggezet`);
            })();
          });
        })();
      },
      evenementLijstToevoegen: async (evenementId: string, naam: string, deadline: Datum | null): Promise<string | null> => {
        const schoon = naam.trim().replace(/\s+/g, ' ');
        const position = Math.max(0, ...(t()?.evenementLijsten ?? []).filter(l => l.occasion_id === evenementId).map(l => l.position)) + 1;
        const velden = { occasion_id: evenementId, name: schoon, due_date: deadline };   // zonder de plek: die kan intussen schuiven
        const { id, r } = await vasteIds.met([hh().ik, 'lijst', velden], vast => a()?.evenementLijstToevoegen(vast, { ...velden, position }));
        if (!r?.ok) return null;
        meld(`${schoon} toegevoegd`);
        return id;
      },
      evenementLijstBijwerken: async (l: EvenementLijst, melding?: string): Promise<Opgeslagen> => {
        const r = rij<EvenementLijstRij>(t()?.evenementLijsten, l.id);
        return r ? na(a()?.evenementLijstBijwerken(r, { name: l.naam.trim().replace(/\s+/g, ' '), due_date: l.deadline }, l.versie), melding) : 'fout';
      },
      evenementLijstVerwijderen: (l: EvenementLijst) => {
        const r = rij<EvenementLijstRij>(t()?.evenementLijsten, l.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.evenementLijstBijwerken(r, { deleted_at: new Date().toISOString() });
          if (u?.ok) vasteIds.vergeet(l.id);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${l.naam} verwijderd`, () => {
            void (async () => {
              const h = await a()?.evenementLijstBijwerken(r, { deleted_at: null }, versie);
              if (!h?.ok) return;
              await sessie.syncObject?.vernieuw();
              meld(`${l.naam} teruggezet`);
            })();
          });
        })();
      },
      evenementItemToevoegen: async (l: EvenementLijst, naam: string): Promise<Opgeslagen> => {
        const schoon = naam.trim().replace(/\s+/g, ' ');
        if (!schoon) return 'fout';
        const velden = { occasion_id: l.evenementId, list_id: l.id, name: schoon };
        const { r } = await vasteIds.met([hh().ik, 'item', velden], vast => a()?.evenementItemToevoegen(vast, velden));
        return na(r && Promise.resolve(r));
      },
      evenementItemHernoemen: async (i: EvenementItem, naam: string): Promise<Opgeslagen> => {
        const r = rij<EvenementItemRij>(t()?.evenementItems, i.id);
        return r ? na(a()?.evenementItemBijwerken(r, { name: naam.trim().replace(/\s+/g, ' ') }, i.versie)) : 'fout';
      },
      // De gewenste stand is het tegendeel van wat dit toestel nu toont; de server houdt het eerste afvinkmoment vast.
      evenementItemAfvinken: (i: EvenementItem) => {
        const r = rij<EvenementItemRij>(t()?.evenementItems, i.id);
        if (r) void na(a()?.evenementItemAfvinken(r, !r.done_at));
      },
      evenementItemVerwijderen: (i: EvenementItem) => {
        const r = rij<EvenementItemRij>(t()?.evenementItems, i.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.evenementItemBijwerken(r, { deleted_at: new Date().toISOString() });
          if (u?.ok) vasteIds.vergeet(i.id);
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${i.naam} verwijderd`, () => {
            void (async () => {
              const h = await a()?.evenementItemBijwerken(r, { deleted_at: null }, versie);
              if (h?.ok) meld(`${i.naam} teruggezet`);
            })();
          });
        })();
      },
      // ---- Notities (besluit 22): de acties van de sync-module (optie notities). ----
      notitieToevoegen: async (n: NieuweNotitie): Promise<string | null> => {
        const sleutel = JSON.stringify(n);
        const verse = () => {
          const p = { id: uuidV4(), regels: (n.regels ?? []).slice(0, MAX_REGELS).map(() => uuidV4()), koppeling: uuidV4() };
          onafNotitie.current.set(sleutel, p);
          return p;
        };
        const voegNotitieToe = (vast: string) => a()?.notitieToevoegen(vast, { title: n.titel, body: n.tekst?.trim() ? n.tekst : null,
          visibility: n.zichtbaarheid === 'prive' ? 'private' : 'household', owner_member_id: hhRef.current?.ik });
        let poging = onafNotitie.current.get(sleutel);
        if (!poging || notitieRij(poging.id)?.deleted_at) poging = verse();
        let r = await voegNotitieToe(poging.id);
        // Opgeslagen bij een eerdere poging en intussen verwijderd: helemaal opnieuw.
        if (r?.verwijderd) { poging = verse(); r = await voegNotitieToe(poging.id); }
        if (!r?.ok) return null;
        const id = poging.id;
        // Eerst ophalen: dan kent de app de versie en de regels tellen op de goede plek.
        await sessie.syncObject?.vernieuw();
        const regelsOk = !n.regels?.length || await regelsErbij(id, n.regels.slice(0, MAX_REGELS), poging.regels);
        let koppelingOk = true;
        if (n.doel) {
          let k = await a()?.notitieKoppelen(id, notitieDoelVelden(n.doel), poging.koppeling);
          if (k?.verwijderd) { poging.koppeling = uuidV4(); k = await a()?.notitieKoppelen(id, notitieDoelVelden(n.doel), poging.koppeling); }
          koppelingOk = !!k?.ok;
        }
        // Niet alles opgeslagen: het venster houdt de invoer vast, opnieuw proberen vult alleen aan.
        if (!regelsOk || !koppelingOk) { meld(`${n.titel} is nog niet helemaal opgeslagen. Probeer het nog eens.`); return null; }
        onafNotitie.current.delete(sleutel);
        meld(`${n.titel} toegevoegd`);
        return id;
      },
      notitieBijwerken: async (n: Notitie): Promise<Bewaard> => {
        const r = notitieRij(n.id);
        if (!r) return { uitkomst: 'fout' };
        const u = await a()?.notitieBijwerken(r, { title: n.titel, body: n.tekst.trim() ? n.tekst : null,
          visibility: n.zichtbaarheid === 'prive' ? 'private' : 'household' }, n.versie ?? r.version);
        if (u?.ok) return { uitkomst: 'ok', versie: (u.data as { version: number }[] | undefined)?.[0]?.version };
        return { uitkomst: u?.melding?.soort === 'conflict' ? 'conflict' : 'fout' };
      },
      notitieVerwijderen: (n: Notitie) => {
        const r = notitieRij(n.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.notitieBijwerken(r, { deleted_at: new Date().toISOString() });
          const versie = (u?.data as { version: number }[] | undefined)?.[0]?.version;
          if (u?.ok && versie != null) meldMetTerug(`${n.titel} verwijderd`, () => { void na(a()?.notitieBijwerken({ ...r, version: versie }, { deleted_at: null }), `${n.titel} teruggezet`); });
        })();
      },
      notitieTerugzetten: (n: Notitie) => {
        const r = notitieRij(n.id);
        if (r) void na(a()?.notitieBijwerken(r, { deleted_at: null }), `${n.titel} teruggezet`);
      },
      notitieRegelsToevoegen: regelsErbij,
      notitieRegelWissel: (regel: NotitieRegel) => { const r = regelRij(regel.id); if (r) void na(a()?.regelAfvinken(r)); },
      // Mislukt het, dan houdt de regel zelf de nieuwe tekst vast, met "Opnieuw proberen" (RegelRij).
      notitieRegelHernoemen: async (regel: NotitieRegel, naam: string): Promise<Opgeslagen> => {
        const r = regelRij(regel.id);
        if (!r) return 'fout';
        const u = await a()?.regelHernoemen(r, naam, regel.versie);
        if (u?.ok) return 'ok';
        return alOpServer(u?.melding?.soort === 'conflict' ? 'conflict' : 'fout', () => regelRij(regel.id), { name: naam }, undefined, regel.versie);
      },
      notitieRegelVerwijderen: (regel: NotitieRegel) => {
        const r = regelRij(regel.id);
        if (!r) return;
        void (async () => {
          const u = await a()?.regelVerwijderen(r);
          if (u?.ok) meldMetTerug(`${regel.naam} verwijderd`, () => { void na(a()?.regelHerstellen(r), `${regel.naam} teruggezet`); });
        })();
      },
      notitieKoppelen: (notitieId: string, doel: NotitieDoel) => { void na(a()?.notitieKoppelen(notitieId, notitieDoelVelden(doel), uuidV4())); },
      notitieOntkoppelen: (k: NotitieKoppeling) => {
        const r = rij<NotitieKoppelingRij>(t()?.notitieKoppelingen, k.id);
        if (r) void na(a()?.notitieOntkoppelen(r));
      },
      notitiePinnen: (n: Notitie, vast: boolean) => { void na(a()?.notitiePinnen(n.id, hhRef.current?.ik ?? '', vast, uuidV4())); },
    };
  }, [sessie, na, meld, meldMetTerug, rij, vasteIds]);

  // Plannen alleen met de optie (anders leeg; de schermen tonen Plannen dan niet). Bijlagen zijn er in v1 niet.
  const plannen = useMemo(() => (toestand?.plannen ?? []).map(naarPlan), [toestand]);
  const onderdelen = useMemo(() => (toestand?.planOnderdelen ?? []).map(naarOnderdeel), [toestand]);
  // Evenementen alleen met de optie (anders leeg; de schermen tonen Evenementen dan niet).
  const evenementen = useMemo(() => (toestand?.evenementen ?? []).map(naarEvenement), [toestand]);
  const evenementLijsten = useMemo(() => (toestand?.evenementLijsten ?? []).map(naarEvenementLijst), [toestand]);
  const evenementItems = useMemo(() => (toestand?.evenementItems ?? []).map(naarEvenementItem), [toestand]);
  const notities = useMemo(() => naarNotities(toestand ?? {}), [toestand]);
  const staat: Staat = { items, ...vak, plannen, onderdelen, planKoppelingen: [], evenementen, evenementLijsten, evenementItems, ...notities, weggeklikt, melding };
  return { staat, ...acties, keuze, sluitKeuze: () => zetKeuze(null) };
}

export type LokaleActies = Omit<ReturnType<typeof useLokaleStaat>, 'staat'>;
