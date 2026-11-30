// Meer → Over deze app → Diagnose (P1 sessiebehoud iPhone; docs/thuisplanner-p1-vervolg-voorstel.md §1). Alleen met
// VITE_SESSIEDIAGNOSE=aan. Het sessielogboek van dit toestel, leesbaar en te kopiëren; er wordt niets verstuurd.
import { useState } from 'react';
import { leesLogboek, logboekTekst, regelTekst, VERSIE } from '../lib/sessielogboek';

/** Kopiëren naar het klembord; zonder Clipboard API (of geweigerd) via een tijdelijk tekstvak. */
async function kopieer(tekst: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(tekst); return true; }
  } catch { /* val terug op het tekstvak */ }
  try {
    const vak = document.createElement('textarea');
    vak.value = tekst;
    vak.setAttribute('readonly', '');
    vak.style.position = 'fixed';
    vak.style.opacity = '0';
    document.body.append(vak);
    vak.select();
    const gelukt = document.execCommand('copy');
    vak.remove();
    return gelukt;
  } catch {
    return false;
  }
}

export function OverDezeApp() {
  const [regels, zetRegels] = useState(() => leesLogboek());
  const [melding, zetMelding] = useState<string | null>(null);
  return (
    <section aria-labelledby="h-over" className="blok">
      <h2 id="h-over" className="sectie-kop">Over deze app</h2>
      <p className="stil-tekst">Versie {VERSIE}</p>
      <details className="diagnose" onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open) zetRegels(leesLogboek()); }}>
        <summary>Diagnose</summary>
        <p className="stil-tekst">
          Wat de app op dit toestel bijhoudt over inloggen en opstarten (de laatste {50} regels). Zonder inlogsleutels,
          e-mailadressen of inhoud. Er wordt niets verstuurd; met Kopieer kun je het zelf doorgeven.
        </p>
        {regels.length === 0
          ? <p className="stil-tekst">Nog geen regels.</p>
          : <pre className="diagnose-logboek" aria-label="Sessielogboek">{regels.map(regelTekst).join('\n')}</pre>}
        <button type="button" className="knop stil" onClick={async () => {
          const gelukt = await kopieer(logboekTekst());
          zetMelding(gelukt ? 'Gekopieerd.' : 'Kopiëren lukte niet. Selecteer de tekst hierboven en kopieer die zelf.');
        }}>Kopieer</button>
        {melding && <p className="stil-tekst" role="status">{melding}</p>}
      </details>
    </section>
  );
}
