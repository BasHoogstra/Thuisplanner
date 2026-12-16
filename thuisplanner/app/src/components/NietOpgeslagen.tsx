import { useSyncExternalStore } from 'react';
import { useApp } from '../lib/context';
import type { Mislukt } from '../lib/mislukte-invoer';

/**
 * Voor een invoerregel die meteen leeg is voor de volgende (notitieregels, evenementitems). Mislukt het opslaan, dan staat die
 * invoer apart, met "Opnieuw proberen"; wat je intussen typt blijft ongemoeid (review PR #127).
 */
export function useInvoerRij(plek: string, opslaan: (namen: string[]) => Promise<boolean>) {
  const { mislukt } = useApp().notitieGeheugen;   // van dit lid: een laat antwoord komt nooit bij een ander account terecht
  const rij = useSyncExternalStore(mislukt.abonneer, () => mislukt.van(plek));
  const stuur = async (m: Mislukt) => { if (!await opslaan(m.namen)) mislukt.voeg(plek, m); };
  return {
    rij,
    bewaar: (namen: string[]) => void stuur({ nr: mislukt.volgendNr(), namen }),
    opnieuw: () => { for (const m of mislukt.neem(plek)) void stuur(m); },
    laatVallen: () => { mislukt.neem(plek); },
  };
}

export function NietOpgeslagen({ invoer }: { invoer: ReturnType<typeof useInvoerRij> }) {
  if (!invoer.rij.length) return null;
  return (
    <div className="notitie-dubbel" role="alert">
      <p>Niet opgeslagen: {invoer.rij.flatMap(m => m.namen).join(', ')}</p>
      <button type="button" className="knop klein" onClick={invoer.opnieuw}>Opnieuw proberen</button>
      <button type="button" className="knop klein stil" onClick={invoer.laatVallen}>Niet toevoegen</button>
    </div>
  );
}
