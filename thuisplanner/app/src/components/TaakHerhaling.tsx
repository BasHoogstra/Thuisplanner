// Hoe een taak herhaalt (besluit 15): één rij keuzes, bij weken ook de dagen, en een laatste keer als je die wilt. Alleen met de
// schakelaar VITE_HERHAALTAKEN (lib/taakreeks.ts). Herhaalt de taak nog niet, dan staat er één rustige knop. De uitkomst staat er in gewone taal onder, met de eerste keer.
import { useState } from 'react';
import { dagLabel } from '../lib/datum';
import { regelTekst } from '../lib/herhaalregel';
import { herhaalFout, regelUitKeuze, WEEKDAGEN, weekdagVan, type HerhaalKeuze, type HerhaalSoort } from '../lib/taakreeks';
import type { Datum } from '../lib/types';

const SOORTEN: { id: HerhaalSoort; label: string }[] = [
  { id: 'geen', label: 'Niet' }, { id: 'dagelijks', label: 'Elke dag' }, { id: 'wekelijks', label: 'Elke week' },
  { id: 'twee-weken', label: 'Om de 2 weken' }, { id: 'maandelijks', label: 'Elke maand' }, { id: 'jaarlijks', label: 'Elk jaar' },
];

export function TaakHerhaling({ keuze, dag, vandaag, kies }: {
  keuze: HerhaalKeuze;
  /** De gekozen dag van de taak; null bij "Ooit" (dan telt vandaag zodra je een herhaling kiest). */
  dag: Datum | null;
  vandaag: Datum;
  kies: (k: HerhaalKeuze) => void;
}) {
  const [open, zetOpen] = useState(keuze.soort !== 'geen');
  if (!open && keuze.soort === 'geen') {
    return (
      <button type="button" className="meer-knop" aria-expanded={false} onClick={() => zetOpen(true)}>
        <span>Herhalen</span>
        <small>Niet</small>
      </button>
    );
  }
  const begin = dag ?? vandaag;
  const weken = keuze.soort === 'wekelijks' || keuze.soort === 'twee-weken';
  const dagen = keuze.dagen.length ? keuze.dagen : [weekdagVan(begin)];
  const uit = regelUitKeuze(keuze, begin);
  const fout = uit && herhaalFout(uit.datum, uit.regel);
  return (
    <div className="veld">
      <span className="veld-label" id="taak-herhaal-label">Herhalen?</span>
      <div className="keuzes" role="group" aria-labelledby="taak-herhaal-label">
        {[...SOORTEN, ...(keuze.eigen ? [{ id: 'zo-laten' as const, label: 'Zoals het was' }] : [])].map(s => (
          <button type="button" key={s.id} className={'keuze' + (keuze.soort === s.id ? ' aan' : '')} aria-pressed={keuze.soort === s.id}
            onClick={() => kies({ ...keuze, soort: s.id })}>{s.label}</button>
        ))}
      </div>
      {weken && (
        <div className="veld-sub"><div className="keuzes" style={{ gap: 4 }} role="group" aria-label="Op welke dagen">
          {WEEKDAGEN.map(w => {
            const aan = dagen.includes(w.id);
            return (
              <button type="button" key={w.id} className={'keuze' + (aan ? ' aan' : '')} aria-pressed={aan} aria-label={w.naam}
                // Minstens één dag blijft gekozen.
                onClick={() => kies({ ...keuze, dagen: !aan ? [...dagen, w.id] : dagen.length > 1 ? dagen.filter(x => x !== w.id) : dagen })}>{w.kort}</button>
            );
          })}
        </div></div>
      )}
      {keuze.soort !== 'geen' && (
        <label className="veld-sub tot-veld">
          <span className="tijd-label">Tot en met <span className="optioneel">(leeg = zonder einde)</span></span>
          <input type="date" id="taak-herhaal-tot" value={keuze.tot} aria-label="Tot en met" aria-invalid={!!fout}
            onChange={e => kies({ ...keuze, tot: e.target.value })} />
        </label>
      )}
      {fout ? <span className="veld-fout" role="alert">{fout}</span>
        : uit && <span className="veld-hulp">{regelTekst(uit.datum, uit.regel)} · eerste keer {dagLabel(uit.datum, vandaag).toLowerCase()}</span>}
    </div>
  );
}
