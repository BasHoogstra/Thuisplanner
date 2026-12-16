// Een venster dat op het antwoord van de server wacht (review PR #127): nog eens klikken of Enter bij een trage verbinding
// start geen tweede opslag, en lukt het niet, dan blijft het venster open met je invoer en deze uitleg.
import { useState } from 'react';

export const OPSLAAN_MISLUKT = 'Opslaan lukte niet. Je invoer staat er nog: probeer het zo opnieuw.';

export function useEenKeer(opslaan: () => Promise<void>) {
  const [bezig, zetBezig] = useState(false);
  async function bewaar(e: { preventDefault(): void }) {
    e.preventDefault();
    if (bezig) return;
    zetBezig(true);
    try { await opslaan(); } finally { zetBezig(false); }
  }
  return { bezig, bewaar };
}
