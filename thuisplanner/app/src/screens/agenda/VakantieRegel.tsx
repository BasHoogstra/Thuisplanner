import { IcFeest, IcKoffer } from '../../components/Iconen';
import { useApp } from '../../lib/context';
import { evenementenOp } from '../../lib/evenement';
import type { Datum } from '../../lib/types';
import { vakantiesOp } from '../../lib/vakantie';

/**
 * F8: een dunne regel met de vakantie op deze dag (zonder terugdatum alleen op de vertrekdag). Tik opent de vakantie.
 * Staat boven het dagblok (Dag) en onder de dagkop (Week, op iPhone ook bij de gekozen dag); de weekstrip en "Rest van
 * de week" noemen de vakantie in tekst.
 */
export function VakantieRegel({ datum }: { datum: Datum }) {
  const { staat, openVakantie, openEvenement } = useApp();
  const op = vakantiesOp(staat.vakanties, datum);
  // Evenementen V1: het evenement zelf als dagregel (de items niet). Online alleen met de schakelaar (anders leeg).
  const ev = evenementenOp(staat.evenementen, datum);
  if (!op.length && !ev.length) return null;
  return (
    <>
      {op.map(({ v, vertrek }) => (
        <button key={v.id} type="button" className="week-vakantie" onClick={() => openVakantie(v.id)} aria-label={`Vakantie ${v.naam}${vertrek ? ', vertrek' : ''}. Openen`}>
          <IcKoffer width={14} height={14} /> {v.naam}{vertrek && ' · vertrek'}
        </button>
      ))}
      {ev.map(e => (
        <button key={e.id} type="button" className="week-vakantie week-evenement" onClick={() => openEvenement(e.id)} aria-label={`Evenement ${e.naam}. Openen`}>
          <IcFeest width={14} height={14} /> {e.naam}
        </button>
      ))}
    </>
  );
}
