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
import { leesUiterlijk, NOG_BEWAREN, type UiterlijkToegang } from './uiterlijk';

/** Zo lang wachten na de laatste wijziging: slepen en klikken achter elkaar is één keer bewaren. */
export const WACHT_MS = 600;

const opslag = {
  staat: (k: string) => { try { return globalThis.localStorage?.getItem(k) === '1'; } catch { return false; } },
  zet: (k: string, aan: boolean) => { try { if (aan) globalThis.localStorage?.setItem(k, '1'); else globalThis.localStorage?.removeItem(k); } catch { /* geldt tot het sluiten */ } },
};

export function useOverzichtOpslag(client: SupabaseClient, account: string, online: boolean, toegang: UiterlijkToegang | null): UiterlijkToegang | null {
  const nu = useRef(toegang);
  nu.current = toegang;
  const aan = toegang !== null;
  const [opAccount, zetOpAccount] = useState(false);
  // Alleen het antwoord op de laatste vraag telt; een wijziging maakt elk lopend antwoord oud.
  const ronde = useRef(0);
  const actief = useRef(true);
  const klok = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sleutel = NOG_BEWAREN + account;

  const stuur = useCallback(async () => {
    clearTimeout(klok.current);
    const mijn = ++ronde.current, u = nu.current?.uiterlijk;
    if (!u) return;
    const r = await client.rpc('set_overview_layout', { p_layout: { indeling: u.indeling, mijn: u.mijn } });
    if (!actief.current || mijn !== ronde.current || r.error) return;
    opslag.zet(sleutel, false);
    zetOpAccount(true);
  }, [client, sleutel]);

  const haal = useCallback(async () => {
    if (opslag.staat(sleutel)) return stuur();   // eerst wat hier nog klaarstaat
    const mijn = ++ronde.current;
    // Zonder filter: RLS geeft alleen de eigen rij. Een eigen vraag, zodat de andere voorkeuren er nooit onder lijden.
    const r = await client.from('account_preferences').select('overzicht').maybeSingle<{ overzicht: unknown }>();
    if (!actief.current || mijn !== ronde.current || r.error || !nu.current) return;
    zetOpAccount(true);
    const van = r.data?.overzicht;
    if (!van || typeof van !== 'object') return;
    const u = nu.current.uiterlijk, n = leesUiterlijk({ ...u, ...van });
    if (n.indeling !== u.indeling || JSON.stringify(n.mijn) !== JSON.stringify(u.mijn)) nu.current.zet({ indeling: n.indeling, mijn: n.mijn });
  }, [client, sleutel, stuur]);

  useEffect(() => {
    actief.current = true;
    return () => { actief.current = false; clearTimeout(klok.current); };
  }, []);

  useEffect(() => {
    if (!aan || !online) return;
    void haal();
    const opZicht = () => {
      if (document.visibilityState === 'visible') void haal();
      else if (opslag.staat(sleutel)) void stuur();   // net gewijzigd en meteen weg: niet op de klok wachten
    };
    document.addEventListener('visibilitychange', opZicht);
    return () => { document.removeEventListener('visibilitychange', opZicht); };
  }, [aan, online, haal, stuur, sleutel]);

  const gewijzigd = useCallback(() => {
    ++ronde.current;
    opslag.zet(sleutel, true);
    clearTimeout(klok.current);
    klok.current = setTimeout(() => { void stuur(); }, WACHT_MS);
  }, [sleutel, stuur]);

  return useMemo(() => toegang && {
    ...toegang, opAccount,
    zet: deel => { toegang.zet(deel); if ('indeling' in deel || 'mijn' in deel) gewijzigd(); },
    herstel: () => { toegang.herstel(); gewijzigd(); },
  }, [toegang, opAccount, gewijzigd]);
}
