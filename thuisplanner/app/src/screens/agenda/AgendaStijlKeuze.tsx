import { useApp } from '../../lib/context';
import type { AgendaStijl } from '../../lib/voorkeuren';

const STIJLEN: { id: AgendaStijl; naam: string; sub: string }[] = [
  { id: 'b', naam: 'Weeklijst', sub: 'De week als lijst en de maand met de gekozen dag eronder' },
  { id: 'a', naam: 'Maand en uren', sub: 'Doorlopende maanden, en een dag met de uren. Heeft geen week: Week opent in de maand' },
];

/**
 * Agenda 2.0: de persoonlijke keuze tussen variant B (standaard) en variant A, voor Persoonlijke instellingen → Agenda.
 * Alleen de eigen weergave. Zonder de migratie online (VITE_AGENDA_A uit) is er geen keuze en toont dit niets.
 */
export function AgendaStijlKeuze() {
  const { voorkeuren: vk, agendaStijl } = useApp();
  if (!vk || !agendaStijl) return null;
  return (
    <fieldset className="instelling-groep" disabled={!vk.kanWijzigen}>
      <legend className="sectie-kop">Indeling van de agenda</legend>
      <ul className="lijst">
        {STIJLEN.map(s => (
          <li key={s.id} className="rij">
            <label className="instelling-regel">
              <span className="rij-inhoud"><span className="rij-titel">{s.naam}</span><span className="rij-sub"><span className="plek">{s.sub}</span></span></span>
              <input type="radio" name="agenda-stijl" value={s.id} checked={vk.voorkeuren.agendaStijl === s.id} onChange={() => void vk.zet('agenda.stijl', s.id)} />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
