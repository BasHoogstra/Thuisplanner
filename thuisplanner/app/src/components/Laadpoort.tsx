import { useState, type ReactNode } from 'react';
import { useApp, type Scherm } from '../lib/context';

/** Schermen die geen gegevens uit de ophaalronde nodig hebben: die blijven altijd bereikbaar (account, uitloggen). */
const ZONDER_GEGEVENS: ReadonlySet<Scherm> = new Set<Scherm>(['meer', 'instellingen']);

/**
 * TP-01 (incident 30 november 2026): zolang er nog nooit gegevens zijn opgehaald, zegt een lege lijst niets. Dan dus geen
 * "niets gepland", maar "Even geduld…" tijdens de eerste ronde en "Kan nu niet laden" als die mislukt. Eén plek rond alle
 * schermen (App.tsx). Na één geslaagde ronde blijft wat er staat gewoon staan, ook bij een latere storing; de balk
 * bovenaan zegt dan dat er geen verbinding is. In de demo is er niets op te halen.
 */
export function Laadpoort({ scherm, titel, children }: { scherm: Scherm; titel: string; children: ReactNode }) {
  const { lokaal } = useApp();
  const [bezig, zetBezig] = useState(false);
  if (!lokaal || lokaal.opgehaald || ZONDER_GEGEVENS.has(scherm)) return children;
  if (lokaal.status === 'laden') {
    return (
      <div className="scherm" aria-busy="true">
        <header className="kop"><h1>{titel}</h1></header>
        <p className="stil-tekst opstart-tekst" role="status">Even geduld…</p>
      </div>
    );
  }
  if (lokaal.status !== 'offline') return children;
  const opnieuw = async () => {
    zetBezig(true);
    try { await lokaal.nakijken(); } finally { zetBezig(false); }
  };
  return (
    <div className="scherm">
      <header className="kop"><h1>{titel}</h1></header>
      <div role="alert">
        <h2 className="sectie-kop">Kan nu niet laden</h2>
        <p className="stil-tekst">We kunnen je gegevens nu even niet ophalen. Thuisplanner probeert het vanzelf opnieuw.</p>
      </div>
      <button type="button" className="knop breed" disabled={bezig} onClick={() => void opnieuw()}>{bezig ? 'Bezig met laden…' : 'Opnieuw proberen'}</button>
    </div>
  );
}
