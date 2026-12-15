import type { CSSProperties } from 'react';
import { lidKleur } from '../../components/Rijen';
import { dagBeeld } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { langeDatum, vanDatum } from '../../lib/datum';
import { beschrijfDag, drukte, maandBegin, maandRaster } from '../../lib/kalender';
import { titelVoor } from '../../lib/rechten';

/**
 * Maand (A5): een rustig raster. Mobiel per dag alleen het getal en één neutraal streepje voor hoe vol de dag is; desktop
 * de eerste twee titels (met een streepje in de lidkleur), "nog n" en "n taken". Geen legenda. Een dag aantikken opent
 * het dagoverzicht.
 */
export function MaandWeergave() {
  const { agenda, zetAgenda, staat, vandaag, nu, lid, huishouden } = useApp();
  const dagen = maandRaster(agenda.datum);
  return (
    <div className="maand">
      <div className="maand-raster" role="table" aria-label="Maandkalender">
        <div className="maand-koppen" role="row">
          {['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'].map(d => (
            <span key={d} role="columnheader" aria-label={d}>{d.slice(0, 2)}</span>
          ))}
        </div>
        {Array.from({ length: dagen.length / 7 }, (_, w) => (
          <div key={w} role="row" className="maand-week">
            {dagen.slice(w * 7, w * 7 + 7).map(datum => {
              const { afspraken, open, isVandaag, verleden } = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
              const buiten = maandBegin(datum) !== maandBegin(agenda.datum);
              const beschrijving = beschrijfDag(afspraken.length, open.length);
              return (
                <div key={datum} role="cell" className={'maand-dag' + (buiten ? ' buiten' : '') + (isVandaag ? ' vandaag' : '')
                  + (verleden ? ' verleden' : '')}>
                  <button type="button" className="maand-knop" onClick={() => zetAgenda({ weergave: 'dag', datum })}
                    aria-label={`${langeDatum(datum)}${isVandaag ? ' (vandaag)' : ''}: ${beschrijving}`}>
                    <span className="maand-nr">{vanDatum(datum).getDate()}</span>
                    <span className={'maand-drukte n' + drukte(afspraken.length + open.length)} aria-hidden="true" />
                    <span className="maand-titels" aria-hidden="true">
                      {afspraken.slice(0, 2).map(a => {
                        const kleur = lidKleur(a.wie, lid);
                        return <span key={a.id} style={kleur ? { '--kleur': kleur } as CSSProperties : undefined}>{titelVoor(a, huishouden.ik)}</span>;
                      })}
                      {afspraken.length > 2 && <span className="nog">nog {afspraken.length - 2}</span>}
                      {open.length > 0 && <span className="nog">{open.length} {open.length === 1 ? 'taak' : 'taken'}</span>}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
