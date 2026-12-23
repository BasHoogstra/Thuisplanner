// Pushmeldingen fase 1, spoor 1b: één ronde van stuur-meldingen, zonder Deno- of netwerkafhankelijkheden, zodat de
// regels rond claims, termijnen, teruggeven en herhalen zonder stack te testen zijn (tests/functies/stuur-meldingen*).
// Naar het voorbeeld van verzendronde.ts (uitnodigingsmails), met dezelfde termijnen en dezelfde RPC-hulp (rpcHerhaal);
// zie docs/thuisplanner-pushmeldingen-ontwerp.md §3.8, §6.1 en §6.2, en het contract §4.
//
// 1. Claimtoken. Elke portie krijgt een eigen token (meldingen_pak). Opnieuw pakken met hetzelfde token geeft dezelfde,
//    nog geldige claim terug, dus ook 'pak' is veilig te herhalen. 'klaar' is idempotent per token.
// 2. Termijnen. De claim duurt CLAIM_MS vanaf de server; de ronde meet vanaf vóór het pak-verzoek, met een marge. Een
//    melding gaat alleen weg als versturen (ook een herhaling na een onzekere uitkomst) en vastleggen nog binnen de
//    claim passen.
// 3. Teruggeven. Wat geclaimd is maar niet aan de pushdienst gegeven, gaat op elke uitweg terug (meldingen_los): dat
//    telt niet als poging. Wat wél gegeven is maar niet vast te leggen was, blijft geclaimd (de database beslist na de
//    termijn).
// 4. Gemist is gemist. De TTL is de resterende geldigheid (ttl_s van pak, min de verstreken tijd, hoogstens 15 min). Is
//    die op, dan gaat er niets weg: 'opnieuw' met code TTL, en de database zet 'gemist' (voorbij geldig_tot).
// 5. Onzeker. Kwam er geen antwoord (de pushdienst kan het verzoek hebben gekregen), dan herhaalt de ronde de verzending
//    hoogstens één keer, binnen de claim en de TTL. Een tweede verzending is onschadelijk: dezelfde `tag` met
//    `renotify: false` vervangt de eerste stil op het toestel. Geeft de herhaling 'opnieuw' (429/5xx/netwerk), dan
//    blijft de uitkomst 'onzeker': nooit een derde verzending, ook niet in een volgende ronde.
// 6. Eén keer per aanroep. Geeft pak een melding terug die deze aanroep al behandelde (de database bood 'opnieuw' meteen
//    weer aan), dan gaat die terug en stopt de aanroep: de volgende ronde (een minuut later) probeert het opnieuw.
import { BUDGET_MS, CLAIM_MS, MARGE_MS, RpcFout, rpcHerhaal, VASTLEG_MS } from './verzendronde.ts';
import { PUSH_MS, type PushRij, type PushUitkomst, ttlSeconden } from './webpush.ts';

/** Meldingen per portie (contract §4: hoogstens 200). Klein genoeg om ruim binnen één claim te blijven. */
export const BATCH = 25;

export type Telling = Record<PushUitkomst, number> & { herhaald: number; niet_vastgelegd: number; terug: number };
export interface Omgeving {
  rpc: <T>(naam: string, args: Record<string, unknown>, opties?: { tijdslimietMs?: number }) => Promise<T>;
  /** Verstuurt één melding met deze TTL; geeft de uitkomst en een korte code (nooit tekst van de dienst). */
  verstuur: (r: PushRij, ttlS: number) => Promise<{ uitkomst: PushUitkomst; code: string }>;
  log: (gegevens: Record<string, string | number | boolean | null>) => void;
  nieuweId: () => string;
  nu?: () => number;
  wacht?: (ms: number) => Promise<void>;
  /** Tijdslimiet van één verzending (voor de rekensom van de claim); standaard PUSH_MS. */
  pushMs?: number;
}

/** Alleen codes voor een logregel: de RPC-naam, de status en de PostgREST-code, of de soort fout. Nooit een bericht. */
export function foutCodes(e: unknown): Record<string, string | number | null> {
  if (e instanceof RpcFout) return { fout: e.naam, status: e.status ?? 'netwerk', code: e.code };
  const naam = (e as { name?: unknown })?.name;
  return { fout: typeof naam === 'string' && /^[A-Za-z]{1,40}$/.test(naam) ? naam : 'onbekend' };
}

/** Eén ronde: porties pakken, versturen en vastleggen, binnen het budget en altijd binnen de claim van elke melding. */
export async function meldingronde(o: Omgeving): Promise<Telling> {
  const nu = o.nu ?? Date.now;
  const pushMs = o.pushMs ?? PUSH_MS;
  const telling: Telling = { verzonden: 0, verlopen: 0, geweigerd: 0, opnieuw: 0, onzeker: 0, herhaald: 0, niet_vastgelegd: 0, terug: 0 };
  const gezien = new Set<string>();
  const start = nu();
  while (nu() - start < BUDGET_MS) {
    const token = o.nieuweId();
    const vanaf = nu();                                           // vóór het verzoek: de claim begint later
    const claimTot = vanaf + CLAIM_MS - MARGE_MS;
    const los = async (ids: string[] | null) => {
      try { telling.terug += Number(await rpcHerhaal<number>(o, 'meldingen_los', { p_token: token, p_ids: ids }, vanaf + CLAIM_MS - 1_000)) || 0; }
      catch (e) { o.log({ uitkomst: 'teruggeven mislukt', ...foutCodes(e) }); }
    };
    let rijen: PushRij[];
    try {
      rijen = (await rpcHerhaal<PushRij[] | null>(o, 'meldingen_pak', { p_token: token, p_max: BATCH }, claimTot)) ?? [];
    } catch (e) {
      await los(null);                                            // misschien toch geclaimd: terug
      throw e;
    }
    if (!rijen.length) break;
    const open = new Set(rijen.map(r => r.id));
    let stop = false;
    try {
      for (const r of rijen) {
        if (gezien.has(r.id)) { o.log({ uitkomst: 'al behandeld', terug: open.size }); stop = true; break; }
        if (nu() + 2 * pushMs + VASTLEG_MS > claimTot) {
          o.log({ uitkomst: 'claim te kort', over_ms: claimTot - nu(), terug: open.size });
          stop = true;
          break;
        }
        gezien.add(r.id);
        // De resterende TTL: ttl_s gold bij pak (ná `vanaf`), dus aftrekken vanaf `vanaf` is aan de veilige kant.
        const rest = () =>ttlSeconden((Number(r.ttl_s) || 0) - Math.ceil((nu() - vanaf) / 1000));
        let v: { uitkomst: PushUitkomst; code: string };
        const ttlS = rest();
        if (ttlS <= 0) v = { uitkomst: 'opnieuw', code: 'TTL' };   // niets versturen; de database zet 'gemist'
        else {
          open.delete(r.id);                                      // vanaf hier aan de pushdienst gegeven
          v = await o.verstuur(r, ttlS);
          if (v.uitkomst === 'onzeker') {
            const ttl2 = rest();
            if (ttl2 > 0 && nu() + pushMs + VASTLEG_MS <= claimTot) {
              telling.herhaald++;
              const tweede = await o.verstuur(r, ttl2);
              // 'opnieuw' na een onzekere eerste verzending blijft onzeker: de eerste kan al bezorgd zijn en de ene
              // herhaling is gebruikt, dus de database mag de melding niet nog eens aanbieden (§6.1).
              v = tweede.uitkomst === 'opnieuw' ? { uitkomst: 'onzeker', code: tweede.code } : tweede;
            }
          }
        }
        const vastgelegd = await rpcHerhaal<boolean>(o, 'meldingen_klaar', { p_id: r.id, p_token: token, p_uitkomst: v.uitkomst, p_code: v.code }, claimTot);
        open.delete(r.id);
        if (vastgelegd === false) telling.niet_vastgelegd++;
        telling[v.uitkomst]++;
      }
    } finally {
      if (open.size) await los([...open]);
    }
    if (stop) break;
  }
  return telling;
}
