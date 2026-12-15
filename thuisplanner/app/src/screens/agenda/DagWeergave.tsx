import { DagBlok } from '../../components/DagBlok';
import { IcPlus } from '../../components/Iconen';
import { useApp } from '../../lib/context';
import { langeDatum } from '../../lib/datum';
import { VakantieRegel } from './VakantieRegel';

/** Eén dag (A4): het dagblok met afspraken en taken, en direct iets toevoegen op die datum. */
export function DagWeergave() {
  const { agenda, openToevoegen } = useApp();
  const { datum } = agenda;
  return (
    <div className="dag-weergave" aria-label={`Dagoverzicht ${langeDatum(datum)}`} role="region">
      <div className="dag-vakantie"><VakantieRegel datum={datum} /></div>
      <DagBlok key={datum} datum={datum} />
      <div className="dag-acties">
        <button type="button" className="knop stil" onClick={() => openToevoegen('afspraak', datum)}
          aria-label={`Afspraak toevoegen op ${langeDatum(datum)}`}>
          <IcPlus width={18} height={18} /> Afspraak
        </button>
        <button type="button" className="knop stil" onClick={() => openToevoegen('taak', datum)}
          aria-label={`Taak toevoegen op ${langeDatum(datum)}`}>
          <IcPlus width={18} height={18} /> Taak
        </button>
      </div>
    </div>
  );
}
