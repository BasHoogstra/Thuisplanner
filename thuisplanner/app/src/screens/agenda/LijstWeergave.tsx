import { Fragment, useState } from 'react';
import { dagBeeld, MAANDEN } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { plusDagen, vanDatum } from '../../lib/datum';
import type { Datum } from '../../lib/types';
import { WeekDag } from './WeekWeergave';

const DRIE_WEKEN = 21;

/** Lijst (Agenda 2.0, variant A): vanaf de gekozen dag alleen de dagen met iets erop, drie weken per keer. */
export function LijstWeergave() {
  const { agenda, staat, vandaag, nu } = useApp();
  const [aantal, zetAantal] = useState(DRIE_WEKEN);
  const [klaarOpen, zetKlaarOpen] = useState<ReadonlySet<Datum>>(new Set());
  const wisselKlaar = (d: Datum) => zetKlaarOpen(oud => { const s = new Set(oud); if (!s.delete(d)) s.add(d); return s; });
  const dagen = Array.from({ length: aantal }, (_, n) => plusDagen(agenda.datum, n))
    .filter(d => !dagBeeld(staat, d, agenda.filter, { vandaag, nu }).leeg);
  return (
    <div className="week week-doorlopend agenda-lijst">
      {!dagen.length && <p className="stil-tekst">Niets gepland in de komende {aantal / 7} weken.</p>}
      {dagen.map((d, n) => (
        <Fragment key={d}>
          {(n === 0 || d.slice(0, 7) !== dagen[n - 1].slice(0, 7)) && <p className="lijst-maand">{MAANDEN[vanDatum(d).getMonth()]} {vanDatum(d).getFullYear()}</p>}
          <WeekDag datum={d} breed={false} klaarOpen={klaarOpen.has(d)} wisselKlaar={wisselKlaar} />
        </Fragment>
      ))}
      <button type="button" className="knop stil lijst-meer" onClick={() => zetAantal(a => a + DRIE_WEKEN)}>Drie weken verder</button>
    </div>
  );
}
