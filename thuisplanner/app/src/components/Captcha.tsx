// Cloudflare Turnstile (alleen online, met een ingestelde sitekey). Meestal onzichtbaar; soms één tik. Het script komt
// van challenges.cloudflare.com (toegestaan in de CSP van de staging- en bètabuild, zie scripts/staging-build.ts).
//
// Een token werkt precies één keer en verloopt na enkele minuten. Daarom:
// - de ouder geeft na elke poging een nieuwe `key`, zodat er altijd een nieuw, ongebruikt token komt;
// - zolang er geen token is en de ouder erom vraagt (opnieuwTonen), blijft "Opnieuw controleren" zichtbaar: de gebruiker
//   kan altijd opnieuw controleren, ook als de widget zichzelf na "Gelukt!" heeft verborgen.
//
// Herstel (19 december 2026, aanleiding: fout 300030 en "Turnstile Widget seem to have hung" op de bèta). Wij sturen het
// opnieuw proberen zelf (retry: 'never' en refresh-timeout: 'never'), zodat er nooit twee herstelpogingen door elkaar lopen:
// - een fout die Cloudflare "opnieuw proberen" noemt, een time-out, of geen antwoord binnen WACHT_MS: eerst stil herstarten
//   (turnstile.reset), hoogstens AUTO_POGINGEN keer;
// - lukt het dan nog niet: de widget wordt zichtbaar (Cloudflare kan dan een vinkje of puzzel tonen), met een melding die
//   zegt wat de gebruiker kan doen, en de foutcode erbij (die kan een gezin aan ons doorgeven);
// - een fout in de instelling (110xxx, 400xxx), een verkeerde klok of een niet-ondersteunde browser: direct de melding.
// De controle zelf blijft altijd verplicht: zonder token geen aanvraag (de ouder), en Supabase Auth toetst het token.
import { useEffect, useRef, useState } from 'react';

interface Turnstile { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void; reset?(id: string): void }
declare global { interface Window { turnstile?: Turnstile } }

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Zo lang mag de onzichtbare controle duren voordat we hem als vastgelopen zien. */
export const WACHT_MS = 15_000;
/** Zo vaak herstarten we stil voordat de widget zichtbaar wordt en de gebruiker een melding krijgt. */
export const AUTO_POGINGEN = 2;

let laden: Promise<void> | null = null;
function laadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  laden ??= new Promise((ok, mis) => {
    const s = document.createElement('script');
    s.src = SCRIPT; s.async = true; s.defer = true;
    s.onload = () => ok(); s.onerror = () => { laden = null; s.remove(); mis(new Error('Turnstile niet geladen')); };
    document.head.appendChild(s);
  });
  return laden;
}

export type Soort = 'netwerk' | 'vast' | 'laden' | 'klok' | 'instelling' | 'browser';
export const MELDING: Record<Soort, string> = {
  netwerk: 'De beveiligingscontrole lukt niet in deze browser of op dit netwerk. Probeer een ander netwerk (bijvoorbeeld mobiele data) of een andere browser, of zet een VPN of adblocker even uit.',
  vast: 'De beveiligingscontrole reageert niet. Kies "Opnieuw controleren". Lukt het dan nog niet, probeer dan een ander netwerk of een andere browser.',
  laden: 'De beveiligingscontrole kon niet laden. Controleer je internetverbinding, of zet een adblocker of VPN even uit.',
  klok: 'De beveiligingscontrole lukt niet. Controleer of de datum en tijd van je toestel kloppen, en laad de pagina opnieuw.',
  instelling: 'De beveiligingscontrole werkt nu niet door een fout aan onze kant. Probeer het later opnieuw.',
  browser: 'Deze browser wordt niet ondersteund door de beveiligingscontrole. Gebruik een recente versie van Chrome, Edge, Safari of Firefox.',
};

/** Wat een foutcode van Turnstile betekent, en of opnieuw proberen zin heeft (tabel van Cloudflare, client-side errors). */
export function soortVan(code: string): { soort: Soort; opnieuw: boolean } {
  if (/^1106\d{2}$/.test(code)) return { soort: 'vast', opnieuw: true };              // 110600, 110620: time-out
  if (/^(110|400)\d{3}$/.test(code)) return { soort: 'instelling', opnieuw: false };   // sitekey, domein, uitgeschakeld
  if (code === '200100') return { soort: 'klok', opnieuw: false };
  if (/^200\d{3}$/.test(code)) return { soort: 'laden', opnieuw: true };               // 200500: iframe laadt niet
  return { soort: 'netwerk', opnieuw: true };                                           // 300xxx, 600xxx en onbekend
}

export function Captcha({ sitekey, opToken, heeftToken = false, opnieuwTonen = false }: {
  sitekey: string;
  opToken: (t: string | null) => void;
  /** Heeft de ouder op dit moment een (nog ongebruikt) token? */
  heeftToken?: boolean;
  /** Toon "Opnieuw controleren" zolang er geen token is (bijvoorbeeld na een poging of een melding). */
  opnieuwTonen?: boolean;
}) {
  const plek = useRef<HTMLDivElement>(null);
  const [ronde, zetRonde] = useState(0);
  const [zichtbaar, zetZichtbaar] = useState(false);
  const [melding, zetMelding] = useState<{ soort: Soort; code: string | null } | null>(null);
  // Stille herstarts sinds de laatste keer dat de gebruiker zelf "Opnieuw controleren" koos (blijft over een nieuwe widget).
  const pogingen = useRef(0);

  useEffect(() => {
    let id: string | null = null;
    let weg = false;
    let wekker: number | undefined;
    const stopWekker = () => { if (wekker !== undefined) { window.clearTimeout(wekker); wekker = undefined; } };
    const toon = (soort: Soort, code: string | null) => {
      stopWekker();
      zetMelding({ soort, code });
      // Zichtbaar maken geeft een nieuwe widget (effect), zodat Cloudflare een vinkje of puzzel kan tonen.
      zetZichtbaar(true);
    };
    // Opnieuw proberen: eerst stil, daarna zichtbaar met de melding.
    const herstel = (soort: Soort, code: string | null) => {
      if (weg) return;
      if (pogingen.current < AUTO_POGINGEN && id && window.turnstile?.reset) {
        pogingen.current += 1;
        window.turnstile.reset(id);
        startWekker();
        return;
      }
      toon(soort, code);
    };
    const startWekker = () => { stopWekker(); wekker = window.setTimeout(() => herstel('vast', null), WACHT_MS); };

    void laadScript().then(() => {
      if (weg || !plek.current || !window.turnstile) return;
      id = window.turnstile.render(plek.current, {
        sitekey, language: 'nl', appearance: zichtbaar ? 'always' : 'interaction-only', retry: 'never',
        // Ook na een time-out van een vinkje of puzzel herstart alleen deze component (via timeout-callback), niet Cloudflare.
        'refresh-timeout': 'never',
        callback: (t: string) => { stopWekker(); pogingen.current = 0; zetMelding(null); opToken(t); },
        'expired-callback': () => opToken(null),
        // Wacht de controle op de gebruiker (vinkje of puzzel), dan loopt hij niet vast: de wekker stopt.
        'before-interactive-callback': () => stopWekker(),
        'timeout-callback': () => { opToken(null); herstel('vast', '110620'); },
        'unsupported-callback': () => { opToken(null); toon('browser', null); },
        // true: wij tonen de fout zelf, Turnstile hoeft hem niet nog eens in de console te zetten.
        'error-callback': (code?: unknown) => {
          opToken(null);
          const c = code === undefined || code === null || code === '' ? null : String(code);
          const { soort, opnieuw } = soortVan(c ?? '');
          if (opnieuw) herstel(soort, c); else toon(soort, c);
          return true;
        },
      });
      startWekker();
    }).catch(() => { if (!weg) { opToken(null); zetMelding({ soort: 'laden', code: null }); } });
    return () => { weg = true; stopWekker(); if (id && window.turnstile) window.turnstile.remove(id); };
  }, [sitekey, opToken, ronde, zichtbaar]);

  // Door de gebruiker: altijd een nieuwe, zichtbare widget, en weer de volle reeks stille herstarts.
  const opnieuw = () => { opToken(null); pogingen.current = 0; zetMelding(null); zetZichtbaar(true); zetRonde(r => r + 1); };
  return (
    <div className="captcha-blok">
      <div ref={plek} className="captcha" aria-label="Controle dat je geen robot bent" />
      {melding && !heeftToken && (
        <p className="veld-hulp" role="status">
          {MELDING[melding.soort]}{melding.code && <> <small>(code {melding.code})</small></>}
        </p>
      )}
      {!heeftToken && (melding || opnieuwTonen) && (
        <button type="button" className="tekstknop" onClick={opnieuw}>Opnieuw controleren</button>
      )}
    </div>
  );
}
