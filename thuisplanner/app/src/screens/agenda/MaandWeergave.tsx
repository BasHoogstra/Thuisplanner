import { useEffect, useState, type CSSProperties } from 'react';
import { IcSter } from '../../components/Iconen';
import { lidKleur } from '../../components/Rijen';
import { beschrijfBeeld, dagBeeld } from '../../lib/agenda';
import { useBreed } from '../../lib/breedte';
import { useApp } from '../../lib/context';
import { langeDatum, vanDatum } from '../../lib/datum';
import { maandBegin, maandRaster, plusMaanden } from '../../lib/kalender';
import { bijzondereDagen } from '../../lib/overzicht';
import { titelVoor } from '../../lib/rechten';
import { useVeeg } from '../../lib/veeg';
import { LaterDezeMaand } from './LaterDezeMaand';
import { WeekDag } from './WeekWeergave';

/**
 * Maand. iPhone en tablet (Agenda 2.0, variant B): per afspraak een balkje in de kleur van de persoon (hoogstens drie; het
 * aantal staat in de beschrijving), een band bij een vakantie, een ster bij een bijzondere dag, en eronder de gekozen dag en
 * (metLijst) de rest van de maand; een tik kiest een dag, opzij vegen een maand. Laptop (A5):
 * de eerste twee titels, "nog n" en "n taken"; een tik opent het dagoverzicht.
 */
export function MaandWeergave({ metLijst = true }: { metLijst?: boolean }) {
  const { agenda, zetAgenda, staat, vandaag, nu, lid, huishouden } = useApp();
  const breed = useBreed();
  const dagen = maandRaster(agenda.datum);
  const [klaarOpen, zetKlaarOpen] = useState(false);
  useEffect(() => { zetKlaarOpen(false); }, [agenda.datum]);   // een andere dag begint weer ingeklapt (A7)
  const veeg = useVeeg(n => zetAgenda({ datum: plusMaanden(agenda.datum, n) }));
  return (
    <div className="maand">
      <div className="maand-raster" role="table" aria-label="Maandkalender" {...(breed ? {} : veeg)}>
        <div className="maand-koppen" role="row">
          {['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'].map(d => (
            <span key={d} role="columnheader" aria-label={d}>{d.slice(0, 2)}</span>
          ))}
        </div>
        {Array.from({ length: dagen.length / 7 }, (_, w) => (
          <div key={w} role="row" className="maand-week">
            {dagen.slice(w * 7, w * 7 + 7).map(datum => {
              const beeld = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
              const { afspraken, open, vakanties, isVandaag, verleden } = beeld;
              const bijzonder = bijzondereDagen(afspraken, datum, huishouden.ik).length > 0;
              const buiten = maandBegin(datum) !== maandBegin(agenda.datum);
              const gekozen = !breed && datum === agenda.datum;
              return (
                <div key={datum} role="cell" className={'maand-dag' + (buiten ? ' buiten' : '') + (isVandaag ? ' vandaag' : '')
                  + (verleden ? ' verleden' : '') + (gekozen ? ' gekozen' : '')}>
                  <button type="button" className="maand-knop" aria-pressed={breed ? undefined : gekozen}
                    onClick={() => zetAgenda(breed ? { weergave: 'dag', datum } : { datum })}
                    aria-label={`${langeDatum(datum)}${isVandaag ? ' (vandaag)' : ''}: ${beschrijfBeeld(beeld)}${bijzonder ? ', bijzondere dag' : ''}`}>
                    <span className="maand-nr">{vanDatum(datum).getDate()}</span>
                    {bijzonder && <IcSter className="maand-ster" width={13} height={13} />}
                    {!breed && (
                      <span className="maand-balkjes" aria-hidden="true">
                        {afspraken.slice(0, 3).map(a => <i key={a.id} style={{ background: lidKleur(a.wie, lid) ?? 'var(--inkt-2)' }} />)}
                      </span>
                    )}
                    {!breed && vakanties.length > 0 && <span className="maand-vakantie" aria-hidden="true" />}
                    {breed && <span className="maand-titels" aria-hidden="true">
                      {afspraken.slice(0, 2).map(a => {
                        const kleur = lidKleur(a.wie, lid);
                        return <span key={a.id} style={kleur ? { '--kleur': kleur } as CSSProperties : undefined}>{titelVoor(a, huishouden.ik)}</span>;
                      })}
                      {afspraken.length > 2 && <span className="nog">nog {afspraken.length - 2}</span>}
                      {open.length > 0 && <span className="nog">{open.length} {open.length === 1 ? 'taak' : 'taken'}</span>}
                    </span>}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {!breed && (
        <>
          <div className="week week-doorlopend maand-gekozen">
            <WeekDag datum={agenda.datum} breed={false} klaarOpen={klaarOpen} wisselKlaar={() => zetKlaarOpen(o => !o)} />
          </div>
          {metLijst && <LaterDezeMaand />}
        </>
      )}
    </div>
  );
}
