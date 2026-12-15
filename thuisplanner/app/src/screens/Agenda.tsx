import { useState } from 'react';
import { IcLinks, IcPijl } from '../components/Iconen';
import { ZonderDatum } from '../components/ZonderDatum';
import { periode, stapDatum } from '../lib/agenda';
import { useBreed } from '../lib/breedte';
import { useApp, type AgendaWeergave } from '../lib/context';
import { DagWeergave } from './agenda/DagWeergave';
import { MaandWeergave } from './agenda/MaandWeergave';
import { TakenWeergave } from './agenda/TakenWeergave';
import { WeekWeergave } from './agenda/WeekWeergave';

// Agenda 2.0, stap 1: wat er in de agenda staat (periode, dag, taken) komt uit lib/agenda.ts. Dit scherm en de bestanden in
// screens/agenda/ tonen het alleen, zodat een tweede weergave dezelfde regels gebruikt.
const WEERGAVEN: { id: AgendaWeergave; label: string }[] = [
  { id: 'dag', label: 'Dag' }, { id: 'week', label: 'Week' }, { id: 'maand', label: 'Maand' }, { id: 'taken', label: 'Taken' },
];

export function Agenda() {
  const { agenda, zetAgenda, vandaag, huishouden, lokaal } = useApp();
  const { weergave, datum, filter } = agenda;
  // A6 (stap 4b): op iPhone en tablet staat het gezinsfilter achter één knop; op de laptop blijven de keuzes zichtbaar.
  const breed = useBreed();
  const [filterOpen, zetFilterOpen] = useState(false);
  const gekozen = filter ? huishouden.leden.find(l => l.id === filter) : undefined;
  const kiesFilter = (f: string | null) => { zetAgenda({ filter: f }); if (!breed) zetFilterOpen(false); };
  const stap = (n: number) => zetAgenda({ datum: stapDatum(weergave, datum, n) });
  const { titel, sub, isNu, eenheid } = periode(weergave, datum, vandaag);

  // Voorstel van 23 november (pakket 1): de kop in twee rijen. Boven de periode met de pijlen en het gezinsfilter, daaronder
  // de vier weergaven op één regel met "Vandaag" ernaast. De zichtbare titel "Agenda" vervalt (de navigatie zegt het al);
  // voor schermlezers blijft er een kop.
  return (
    <div className="scherm scherm-breed agenda">
      <header className="kop agenda-kop">
        <h1 className="sr-only">Agenda</h1>
        <div className="agenda-titelrij">
          {weergave !== 'taken' ? (
            <div className="week-balk">
              <p className="week-titel" aria-live="polite">
                <span>{titel}</span>
                {sub && <small>{sub}</small>}
              </p>
              <button type="button" className="icoonknop" onClick={() => stap(-1)} aria-label={`Vorige ${eenheid}`}><IcLinks /></button>
              <button type="button" className="icoonknop" onClick={() => stap(1)} aria-label={`Volgende ${eenheid}`}><IcPijl /></button>
            </div>
          ) : <p className="week-titel"><span>Taken</span></p>}
          {!breed && (
            <button type="button" className={'keuze klein filter-knop' + (gekozen ? ' aan' : '')} aria-expanded={filterOpen}
              aria-controls="agenda-filter" aria-label={`Wiens agenda: ${gekozen?.naam ?? 'Iedereen'}`} onClick={() => zetFilterOpen(!filterOpen)}>
              {gekozen ? (
                <><span className="stip" style={{ background: gekozen.kleur }} aria-hidden="true" />{gekozen.naam}</>
              ) : (
                <span className="filter-stippen" aria-hidden="true">
                  {huishouden.leden.map(l => <span key={l.id} className="stip" style={{ background: l.kleur }} />)}
                </span>
              )}
              <IcPijl className="filter-pijl" width={16} height={16} />
            </button>
          )}
        </div>
        <div className="agenda-balk">
          <div className="agenda-weergaven">
            <div className="segment klein vier" role="tablist" aria-label="Weergave">
              {WEERGAVEN.map(w => (
                <button key={w.id} type="button" role="tab" aria-selected={weergave === w.id}
                  className={'segment-knop' + (weergave === w.id ? ' aan' : '')} onClick={() => { zetAgenda({ weergave: w.id }); zetFilterOpen(false); }}>
                  {w.label}
                </button>
              ))}
            </div>
            {weergave !== 'taken' && !isNu && (
              <button type="button" className="keuze klein naar-vandaag" onClick={() => zetAgenda({ datum: vandaag })} aria-label="Naar vandaag">Vandaag</button>
            )}
          </div>
          {(breed || filterOpen) && (
            <div id="agenda-filter" className="filter-rij" role="group" aria-label="Wiens agenda">
              <button type="button" className={'keuze klein' + (filter === null ? ' aan' : '')} aria-pressed={filter === null}
                onClick={() => kiesFilter(null)}>Iedereen</button>
              {huishouden.leden.map(l => (
                <button key={l.id} type="button" className={'keuze klein' + (filter === l.id ? ' aan' : '')} aria-pressed={filter === l.id}
                  onClick={() => kiesFilter(filter === l.id ? null : l.id)}>
                  <span className="stip" style={{ background: l.kleur }} aria-hidden="true" />{l.naam}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {weergave === 'dag' && <div className="dag-raster"><DagWeergave /><ZonderDatum zij /></div>}
      {weergave === 'week' && <><WeekWeergave /><ZonderDatum /></>}
      {weergave === 'maand' && <MaandWeergave />}
      {weergave === 'taken' && <TakenWeergave />}
      <p className="demo-noot">{lokaal ? 'Nog niet' : 'Demo'}: delen met mensen buiten het gezin en uitnodigingen komen in een latere fase.</p>
    </div>
  );
}
