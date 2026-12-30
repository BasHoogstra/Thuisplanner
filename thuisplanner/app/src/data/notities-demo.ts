// Verzonnen voorbeeldnotities voor de demo (besluit 22). Niets hiervan gaat naar een server.
import type { Notitie, NotitieKoppeling, NotitieRegel } from '../lib/types';
import { huishouden } from './demo';

export function demoNotities(vandaag: string): { notities: Notitie[]; notitieRegels: NotitieRegel[]; notitieKoppelingen: NotitieKoppeling[] } {
  const op = (uur: number) => `${vandaag}T0${uur}:00:00.000Z`;
  const basis = { tekst: '', zichtbaarheid: 'huishouden' as const, eigenaar: huishouden.ik, vastgepind: false, versie: 1 };
  return {
    notities: [
      { ...basis, id: 'n-kerstdorp', titel: 'Kerstdorpactie', tekst: 'Ruilen met de buren kan.', vastgepind: true, gewijzigd: op(8) },
      { ...basis, id: 'n-cadeau', titel: 'Cadeau-ideeën', tekst: 'Voor de verjaardag: een boek of een bon.', zichtbaarheid: 'prive', gewijzigd: op(7) },
    ],
    notitieRegels: ['Bakkerij', 'Kerk', 'Molen', 'Brug'].map((naam, i) => ({ id: `nr-${i + 1}`, notitieId: 'n-kerstdorp', naam, volgorde: i + 1, afgevinkt: i < 2, versie: 1 })),
    notitieKoppelingen: [{ id: 'nk-1', notitieId: 'n-kerstdorp', doel: { soort: 'boodschappen' } }],
  };
}
