import { useState, useSyncExternalStore } from 'react';
import { useApp } from '../lib/context';
import { MislukteInvoer, type Mislukt } from '../lib/mislukte-invoer';

/**
 * Voor een invoerregel die meteen leeg is voor de volgende (boodschappen, taken, pakitems). Mislukt het opslaan, dan staat die
 * invoer apart met "Opnieuw proberen", en blijft wat je intussen typt ongemoeid. Wachten op het antwoord blokkeert de regel
 * nooit. Elke invoer blijft apart en ongewijzigd, ook na wegnavigeren (de lijst staat buiten het scherm, per lid).
 *
 * `opslaan` geeft terug wat niet veilig is: true (alles goed), false (niets), of de namen die niet zijn opgeslagen.
 */
export function useInvoerRij(plek: string, opslaan: (namen: string[]) => Promise<boolean | string[]>) {
  const [eigen] = useState(() => new MislukteInvoer());
  const mislukt = useApp().mislukteInvoer ?? eigen;   // van dit lid: een laat antwoord komt nooit bij een ander account terecht
  const rij = useSyncExternalStore(mislukt.abonneer, () => mislukt.van(plek));
  const stuur = async (m: Mislukt) => {
    const u = await opslaan(m.namen);
    const over = u === true ? [] : u === false ? m.namen : u;
    if (over.length) mislukt.voeg(plek, { ...m, namen: over });
  };
  return {
    rij,
    bewaar: (namen: string[]) => void stuur({ nr: mislukt.volgendNr(), namen }),
    opnieuw: () => { for (const m of mislukt.neem(plek)) void stuur(m); },
    laatVallen: () => { mislukt.neem(plek); },
  };
}

export function NietOpgeslagen({ invoer, laat = 'Niet toevoegen' }: { invoer: ReturnType<typeof useInvoerRij>; laat?: string }) {
  if (!invoer.rij.length) return null;
  return (
    <div className="niet-opgeslagen" role="alert">
      <p>Niet opgeslagen: {invoer.rij.flatMap(m => m.namen).join(', ')}</p>
      <button type="button" className="knop klein" onClick={invoer.opnieuw}>Opnieuw proberen</button>
      <button type="button" className="knop klein stil" onClick={invoer.laatVallen}>{laat}</button>
    </div>
  );
}
