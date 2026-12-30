import { dagStippen, weekDagen } from '../lib/agenda';
import { useApp } from '../lib/context';
import { langeDatum, vanDatum, weekdagKort } from '../lib/datum';
import { beschrijfDag, dagInhoud } from '../lib/kalender';
import { evenementenOp } from '../lib/evenement';
import { vakantiesOp } from '../lib/vakantie';
import type { Datum } from '../lib/types';

/** Brengt een dag van de weeklijst direct onder de vaste kop; de kop zelf verschuift niet. Maandag is gewoon bovenaan. */
export function toonWeekDag(datum: Datum) {
  const dag = document.getElementById(`week-${datum}`), kop = document.querySelector<HTMLElement>('.agenda-kop');
  if (!dag || !kop) return;
  const vast = getComputedStyle(kop).position === 'sticky' ? kop.offsetHeight : 0;
  window.scrollTo({ top: dag.previousElementSibling ? dag.getBoundingClientRect().top + window.scrollY - vast + 1 : 0 });
}

/**
 * De weekstrip op iPhone en tablet (Agenda 2.0, variant B, K2): zeven dagen met per persoon die iets heeft een stip in
 * diens kleur; de naam staat in de rij zelf en in de beschrijving. Vandaag heeft een ring, de gekozen dag is gevuld. Een tik
 * brengt die dag in de weeklijst bovenin.
 */
export function Weekstrip() {
  const { agenda, zetAgenda, staat, vandaag, lid } = useApp();
  return (
    <div className="weekstrip" role="group" aria-label="Kies een dag">
      {weekDagen(agenda.datum).map(d => {
        const { afspraken, taken } = dagInhoud(staat.items, d, agenda.filter);
        const open = taken.filter(t => !t.klaar).length;
        const vakanties = [...vakantiesOp(staat.vakanties, d).map(({ v }) => `Vakantie ${v.naam}`), ...evenementenOp(staat.evenementen ?? [], d).map(e => `Evenement ${e.naam}`)];
        const { wie, meer } = dagStippen(afspraken);
        return (
          <button key={d} type="button" aria-pressed={d === agenda.datum} onClick={() => { zetAgenda({ datum: d }); toonWeekDag(d); }}
            className={'strip-dag' + (d === vandaag ? ' vandaag' : '') + (d < vandaag ? ' verleden' : '')}
            aria-label={`${langeDatum(d)}${d === vandaag ? ', vandaag' : ''}: ${[...vakanties, beschrijfDag(afspraken.length, open)].join(', ')}`}>
            <span className="strip-naam" aria-hidden="true">{weekdagKort(d)}</span>
            <span className="strip-nr" aria-hidden="true">{vanDatum(d).getDate()}</span>
            <span className="strip-stippen" aria-hidden="true">
              {wie.map(id => <i key={id ?? 'gezin'} style={{ background: (id && lid(id)?.kleur) || 'var(--inkt-2)' }} />)}
              {meer && '+'}
            </span>
          </button>
        );
      })}
    </div>
  );
}
