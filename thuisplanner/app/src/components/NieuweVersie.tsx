import { useCallback, useEffect, useRef, useState } from 'react';
import { wachtTotOpgeslagen } from '../lib/onderweg';
import { eigenVersie, ietsBezig, KIJK_MS, magVanzelf, onthoudHerladen, versieOpServer, WEG_MS } from '../lib/versie';

/** Alleen in een echte build op een website; niet in de ontwikkelserver, de tests en het losse demobestand. */
const AAN = import.meta.env.PROD && /^https?:$/.test(window.location.protocol);
/** Terug in de app heeft een telefoon soms nog geen verbinding: dan nog één keer. */
const NOG_EENS_MS = 4_000;
/** Zo lang wacht bijwerken op een wijziging die nog naar de server onderweg is. */
const OPSLAAN_MS = 10_000;

/**
 * Houdt de app bij de tijd (zie lib/versie.ts). Kom je terug in de app en staat er een nieuwe versie, dan herlaadt hij
 * zelf, maar alleen als je nog niets hebt aangeraakt en er niets verloren kan gaan. Anders één rustige regel met een knop.
 * `openstaand`: er zijn opdrachten die de server nog niet heeft bevestigd, of invoer die apart staat.
 */
export function NieuweVersie({ openstaand, aan = AAN, herlaad = () => window.location.reload() }: {
  openstaand: () => boolean; aan?: boolean; herlaad?: () => void;
}) {
  const [nieuw, zetNieuw] = useState(false);
  const [zeker, zetZeker] = useState<null | 'invoer' | 'onderweg'>(null);
  const [wacht, zetWacht] = useState(false);
  const afh = useRef({ openstaand, herlaad });
  afh.current = { openstaand, herlaad };

  useEffect(() => {
    const eigen = aan ? eigenVersie() : null;
    if (!eigen) return;
    let ronde = 0, aangeraakt = false, wegSinds: number | null = null, later: number | undefined;
    const raak = () => { aangeraakt = true; };
    const kijk = async (vanzelf: boolean, nogEens = true) => {
      const deze = ++ronde;
      window.clearTimeout(later);
      const server = await versieOpServer();
      if (deze !== ronde || document.visibilityState !== 'visible') return;
      if (!server) {
        if (nogEens) later = window.setTimeout(() => void kijk(vanzelf, false), NOG_EENS_MS);
        return;
      }
      if (server === eigen) { zetNieuw(false); return; }
      const opgeslagen = vanzelf && await wachtTotOpgeslagen(OPSLAAN_MS);
      if (deze !== ronde || document.visibilityState !== 'visible') return;
      const nu = Date.now();
      if (opgeslagen && !aangeraakt && !ietsBezig() && !afh.current.openstaand() && magVanzelf(nu) && onthoudHerladen(nu)) afh.current.herlaad();
      else zetNieuw(true);
    };
    const terug = (lang: boolean) => { aangeraakt = false; void kijk(lang); };
    const opZicht = () => {
      if (document.visibilityState !== 'visible') { wegSinds = Date.now(); return; }
      terug(wegSinds !== null && Date.now() - wegSinds >= WEG_MS);
    };
    // Terug via de geschiedenis van de browser: de hele pagina komt uit het geheugen.
    const opTonen = (e: PageTransitionEvent) => { if (e.persisted) terug(true); };
    document.addEventListener('visibilitychange', opZicht);
    window.addEventListener('pageshow', opTonen);
    for (const s of ['pointerdown', 'keydown'] as const) window.addEventListener(s, raak, true);
    const klok = window.setInterval(() => { if (document.visibilityState === 'visible') void kijk(false, false); }, KIJK_MS);
    void kijk(true);
    return () => {
      ronde = -1;
      document.removeEventListener('visibilitychange', opZicht);
      window.removeEventListener('pageshow', opTonen);
      for (const s of ['pointerdown', 'keydown'] as const) window.removeEventListener(s, raak, true);
      window.clearInterval(klok);
      window.clearTimeout(later);
    };
  }, [aan]);

  const werkBij = useCallback(async () => {
    zetWacht(true);
    const opgeslagen = await wachtTotOpgeslagen(OPSLAAN_MS);
    zetWacht(false);
    if (ietsBezig() || afh.current.openstaand()) zetZeker('invoer');
    else if (!opgeslagen) zetZeker('onderweg');
    else afh.current.herlaad();
  }, []);

  if (!nieuw) return null;
  return (
    <div className="sync-waarschuwing nieuwe-versie" role="status">
      <span>{zeker === 'invoer' ? 'Er staat nog invoer open die niet is opgeslagen. Die kan verloren gaan als je nu bijwerkt.'
        : zeker ? 'Je laatste wijziging is nog onderweg. Die kan verloren gaan als je nu bijwerkt.'
          : 'Er is een nieuwe versie van Thuisplanner.'}</span>
      {zeker ? <>
        <button type="button" className="melding-knop" onClick={() => zetZeker(null)}>Nog niet</button>
        <button type="button" className="melding-knop" onClick={() => afh.current.herlaad()}>Toch bijwerken</button>
      </> : <button type="button" className="melding-knop" disabled={wacht} onClick={() => void werkBij()}>{wacht ? 'Even opslaan…' : 'Bijwerken'}</button>}
    </div>
  );
}
