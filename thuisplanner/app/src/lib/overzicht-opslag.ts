// De indeling van Vandaag bij het account (opdracht Bas, 29 december 2026): de gekozen weergave en Mijn Vandaag gelden op elk
// toestel. Stijl, kleur en licht of donker blijven per toestel (lib/uiterlijk.ts).
//
// Een keuze geldt meteen en staat altijd op dit toestel. Daarna gaat ze naar de eigen rij in account_preferences (kolom
// `overzicht`, migratie 20261218120000). Lukt dat niet (geen verbinding, of de migratie staat er nog niet), dan blijft de keuze
// hier staan en gaat ze bij de volgende gelegenheid alsnog mee. Het gaat alleen om de eigen weergave, nooit om inhoud.
//
// Wie zijn indeling na deze wijziging nog niet aanraakte, heeft op de server niets: dan verandert er op geen toestel iets.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LAATSTE_KEUZE, leesUiterlijk, NOG_BEWAREN, type Uiterlijk, type UiterlijkToegang } from './uiterlijk';

/** Zo lang wachten na de laatste wijziging: slepen en klikken achter elkaar is één keer bewaren. */
export const WACHT_MS = 600;

type Weergave = Pick<Uiterlijk, 'indeling' | 'mijn'>;
const deel = (u: Uiterlijk): Weergave => ({ indeling: u.indeling, mijn: u.mijn });

// Wat nog naar het account moet, staat hier zelf, niet alleen dát er iets moet: een ander tabblad van hetzelfde account kan een
// oudere weergave in beeld hebben en stuurt dan toch de laatste keuze.
const opslag = {
  lees: (k: string) => { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } },
  zet: (k: string, w: Weergave & { kenmerk?: string }) => { try { globalThis.localStorage?.setItem(k, JSON.stringify(w)); } catch { /* geldt tot het sluiten */ } },
  weg: (k: string) => { try { globalThis.localStorage?.removeItem(k); } catch { /* niets te wissen */ } },
};
function klaargezet(ruw: string | null, u: Uiterlijk): Weergave {
  try { const w = JSON.parse(ruw ?? 'null'); if (w && typeof w === 'object') return deel(leesUiterlijk({ ...u, ...w })); } catch { /* onleesbaar: wat in beeld staat */ }
  return deel(u);
}

// Eén schrijfactie tegelijk per account: anders kan een trage oudere keuze op de server over de nieuwste heen vallen. Bewust
// buiten de hook: bij een uitnodiging verdwijnt het scherm even, en dan loopt een verzoek gewoon door.
const rij = new Map<string, Promise<void>>();

export function useOverzichtOpslag(client: SupabaseClient, account: string, online: boolean, toegang: UiterlijkToegang | null): UiterlijkToegang | null {
  const nu = useRef(toegang);
  nu.current = toegang;
  const aan = toegang !== null;
  const [opAccount, zetOpAccount] = useState(false);
  // Alleen het antwoord op de laatste vraag telt; een wijziging maakt elk lopend antwoord oud.
  const ronde = useRef(0);
  const actief = useRef(true);
  const klok = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sleutel = NOG_BEWAREN + account, keuze = LAATSTE_KEUZE + account;

  const neemOver = (w: Weergave) => {
    const t = nu.current;
    if (t && JSON.stringify(w) !== JSON.stringify(deel(t.uiterlijk))) t.zet(w);
  };

  const schrijf = useCallback(async (): Promise<void> => {
    const mijn = ++ronde.current, u = nu.current?.uiterlijk;
    if (!u) return;
    const ruw = opslag.lees(sleutel), w = klaargezet(ruw, u), toen = opslag.lees(keuze);
    const r = await client.rpc('set_overview_layout', { p_layout: w });
    const laatst = opslag.lees(keuze);
    if (laatst !== null && laatst !== toen && opslag.lees(sleutel) === null) {
      // Een ander tabblad bewaarde intussen een nieuwere keuze; deze oudere kan daar op de server overheen gevallen zijn.
      opslag.zet(sleutel, klaargezet(laatst, u));
      return schrijf();   // ook als dit scherm al weg is
    }
    if (!actief.current || mijn !== ronde.current || r.error) return;
    zetOpAccount(true);
    if (opslag.lees(sleutel) !== ruw) return;   // intussen koos een ander tabblad iets nieuws: dat gaat nog mee
    opslag.weg(sleutel);
    neemOver(w);
  }, [client, sleutel, keuze]);

  const stuur = useCallback((): Promise<void> => {
    clearTimeout(klok.current);
    const beurt = (rij.get(sleutel) ?? Promise.resolve()).then(async () => {
      if (!actief.current) return;                                     // wat klaarstaat, blijft staan voor het volgende scherm
      if (opslag.lees(sleutel) === null) return zetOpAccount(true);    // een eerdere beurt bewaarde het al
      await schrijf();
    }).catch(() => { /* blijft klaarstaan voor de volgende gelegenheid */ });
    rij.set(sleutel, beurt);
    return beurt;
  }, [schrijf, sleutel]);

  const haal = useCallback(async (): Promise<void> => {
    if (opslag.lees(sleutel) !== null) return stuur();   // eerst wat hier nog klaarstaat
    const mijn = ++ronde.current, toen = opslag.lees(keuze);
    // Zonder filter: RLS geeft alleen de eigen rij. Een eigen vraag, zodat de andere voorkeuren er nooit onder lijden.
    const r = await client.from('account_preferences').select('overzicht').maybeSingle<{ overzicht: unknown }>();
    if (!actief.current || mijn !== ronde.current || r.error || !nu.current) return;
    if (opslag.lees(sleutel) !== null) return stuur();   // intussen gekozen in een ander tabblad: die keuze is nieuwer
    // Of daar gekozen én al bewaard: dan kan dit antwoord van vóór die keuze zijn. Opnieuw vragen, niet terugzetten.
    if (opslag.lees(keuze) !== toen) return haal();
    zetOpAccount(true);
    const van = r.data?.overzicht;
    if (van && typeof van === 'object') neemOver(deel(leesUiterlijk({ ...nu.current.uiterlijk, ...van })));
  }, [client, sleutel, keuze, stuur]);

  useEffect(() => {
    actief.current = true;
    return () => { actief.current = false; clearTimeout(klok.current); };
  }, []);

  useEffect(() => {
    if (!aan || !online) return;
    void haal();
    const opZicht = () => {
      if (document.visibilityState === 'visible') void haal();
      else if (opslag.lees(sleutel) !== null) void stuur();   // net gewijzigd en meteen weg: niet op de klok wachten
    };
    document.addEventListener('visibilitychange', opZicht);
    return () => { document.removeEventListener('visibilitychange', opZicht); };
  }, [aan, online, haal, stuur, sleutel]);

  const gewijzigd = useCallback((w: Weergave) => {
    ++ronde.current;
    opslag.zet(sleutel, w);
    opslag.zet(keuze, { ...w, kenmerk: `${Date.now()}-${Math.random()}` });
    clearTimeout(klok.current);
    klok.current = setTimeout(() => { void stuur(); }, WACHT_MS);
  }, [sleutel, keuze, stuur]);

  return useMemo(() => toegang && {
    ...toegang, opAccount,
    // Het antwoord van zet is de hele nieuwe stand: twee keuzes vlak na elkaar gaan dan allebei mee.
    zet: d => { const u = toegang.zet(d); if ('indeling' in d || 'mijn' in d) gewijzigd(deel(u)); return u; },
    herstel: () => { const u = toegang.herstel(); gewijzigd(deel(u)); return u; },
  }, [toegang, opAccount, gewijzigd]);
}
