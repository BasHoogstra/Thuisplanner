import { IcKoffer } from '../../components/Iconen';
import { useApp } from '../../lib/context';
import type { Datum } from '../../lib/types';
import { vakantiesOp } from '../../lib/vakantie';

/**
 * F8: een dunne regel met de vakantie op deze dag (zonder terugdatum alleen op de vertrekdag). Tik opent de vakantie.
 * Staat boven het dagblok (Dag) en onder de dagkop (Week, op iPhone ook bij de gekozen dag); de weekstrip en "Rest van
 * de week" noemen de vakantie in tekst.
 */
export function VakantieRegel({ datum }: { datum: Datum }) {
  const { staat, openVakantie } = useApp();
  const op = vakantiesOp(staat.vakanties, datum);
  if (!op.length) return null;
  return (
    <>
      {op.map(({ v, vertrek }) => (
        <button key={v.id} type="button" className="week-vakantie" onClick={() => openVakantie(v.id)} aria-label={`Vakantie ${v.naam}${vertrek ? ', vertrek' : ''}. Openen`}>
          <IcKoffer width={14} height={14} /> {v.naam}{vertrek && ' · vertrek'}
        </button>
      ))}
    </>
  );
}
