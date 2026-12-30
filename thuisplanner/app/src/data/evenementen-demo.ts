// Evenementen V1: een fictief voorbeeld voor de demo (het verzonnen gezin De Boer). Geen echte gegevens.
import { plusDagen } from '../lib/datum';
import type { Datum, Evenement, EvenementItem, EvenementLijst } from '../lib/types';

export interface DemoEvenementen {
  evenementen: Evenement[];
  evenementLijsten: EvenementLijst[];
  evenementItems: EvenementItem[];
}

export function demoEvenementen(vandaag: Datum): DemoEvenementen {
  const d = (n: number) => plusDagen(vandaag, n);
  const FEEST = 'ev-daan', TRAKTATIE = 'evl-traktatie', MEE = 'evl-mee';
  const item = (id: string, lijstId: string, naam: string, klaar = false): EvenementItem =>
    ({ id, evenementId: FEEST, lijstId, naam, klaar, klaarDoor: klaar ? 'm-eva' : null });
  return {
    evenementen: [{ id: FEEST, naam: 'Verjaardag Daan', datum: d(9), omschrijving: 'Feestje thuis, vanaf 14:00.' }],
    evenementLijsten: [
      { id: TRAKTATIE, evenementId: FEEST, naam: 'Traktatie school', deadline: d(7), volgorde: 1 },
      { id: MEE, evenementId: FEEST, naam: 'Spullen klaarzetten', deadline: d(9), volgorde: 2 },
    ],
    evenementItems: [
      item('evi-1', TRAKTATIE, 'Aantal kinderen in de klas vragen', true),
      item('evi-2', TRAKTATIE, 'Bekertjes kopen'),
      item('evi-3', TRAKTATIE, 'Traktatie maken'),
      item('evi-4', MEE, 'Slingers ophangen'),
      item('evi-5', MEE, 'Ballonnen opblazen'),
    ],
  };
}
