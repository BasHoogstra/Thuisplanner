import { useState, type CSSProperties } from 'react';
import { IcLinks, IcPijl } from '../../components/Iconen';
import { AfspraakRij, afspraakNaam, lidKleur, TaakRij } from '../../components/Rijen';
import { beschrijfDag } from '../../lib/kalender';
import { langeDatum, langeDatumHoofdletter, vanDatum, weekBereik, weekdagKort } from '../../lib/datum';
import { weekVan } from '../../lib/overzicht';
import { titelVoor } from '../../lib/rechten';
import type { Datum } from '../../lib/types';
import { isVoorbij, takenOp } from '../../lib/vandaag';
import { taakLabel } from './gegevens';
import { Afgerond, BijzondereDag, BlokKop, Doorkijk, metGroep, TakenRest, Uitnodigingen, Verder, type IndelingProps } from './delen';

const PER_DAG = 4;

/** Weekplanner (hoort bij Flow): de week als strook, met de gekozen dag open en de andere dagen als korte regels. */
export function Weekplanner({ o }: IndelingProps) {
  const { app, vandaag, toon } = o;
  const { items } = app.staat;
  const [week, zetWeek] = useState(0);
  const [gekozen, zetGekozen] = useState<Datum | null>(null);
  const dagen = weekVan(items, vandaag, week).map(d => (toon.afspraken ? d : { ...d, afspraken: [] }));
  const open = gekozen ?? (week === 0 ? vandaag : dagen[0].datum);
  const takenVan = (d: Datum) => (!toon.taken ? [] : d === vandaag ? o.taken : takenOp(items, d).filter(t => !t.klaar && t.datum! >= vandaag));
  // Wie een onderdeel verbergt, leest niet dat er niets is: alleen wat er wél staat telt mee in de tekst.
  const leeg = toon.afspraken && toon.taken ? 'Niets gepland' : toon.afspraken ? 'Geen afspraken' : toon.taken ? 'Geen open taken' : '';
  const aantal = dagen.reduce((n, d) => n + d.afspraken.length, 0);
  const blader = (n: number) => { zetWeek(week + n); zetGekozen(null); };
  const kies = (d: Datum) => {
    zetGekozen(d);
    // Na het tekenen: de gekozen dag in beeld, als die er nog niet staat.
    requestAnimationFrame(() => document.getElementById(`plan-${d}`)?.scrollIntoView?.({ block: 'nearest' }));
  };
  return (
    <>
      <header className="kop">
        <h1>{o.groet}, {o.naam}</h1>
        <p className="kop-samenvatting">{o.samenvatting}</p>
      </header>
      <BijzondereDag o={o} />
      <Uitnodigingen />
      <section className="week-held" aria-label="Week">
        <div className="week-held-kop">
          <div aria-live="polite">
            <h2>{week === 0 ? 'Deze week' : week === 1 ? 'Volgende week' : week === -1 ? 'Vorige week' : weekBereik(dagen[0].datum)}</h2>
            <p>{Math.abs(week) < 2 && <>{weekBereik(dagen[0].datum)}{toon.afspraken && ' · '}</>}{toon.afspraken && (aantal === 1 ? '1 afspraak' : `${aantal} afspraken`)}</p>
          </div>
          <div className="week-held-knoppen">
            {week !== 0 && <button type="button" className="week-held-nu" onClick={() => blader(-week)}>Nu</button>}
            <button type="button" onClick={() => blader(-1)} aria-label="Een week terug"><IcLinks /></button>
            <button type="button" onClick={() => blader(1)} aria-label="Een week verder"><IcPijl width={20} height={20} /></button>
          </div>
        </div>
        <div className="week-held-dagen" role="group" aria-label="Kies een dag">
          {dagen.map(({ datum, afspraken }) => (
            <button key={datum} type="button" aria-pressed={datum === open} className={datum === vandaag ? 'vandaag' : undefined} onClick={() => kies(datum)}
              aria-label={`${langeDatum(datum)}${datum === vandaag ? ', vandaag' : ''}: ${afspraken.length || takenVan(datum).length ? beschrijfDag(afspraken.length, takenVan(datum).length) : leeg.toLowerCase()}`}>
              <span aria-hidden="true">{weekdagKort(datum)}</span>
              <strong aria-hidden="true">{vanDatum(datum).getDate()}</strong>
              <i aria-hidden="true">{afspraken.length > 0 && <b style={{ width: Math.min(afspraken.length, 4) * 5 }} />}</i>
            </button>
          ))}
        </div>
      </section>

      <BlokKop id="h-week" titel="Per dag" link="Agenda" naar={() => o.naarAgenda({ weergave: 'week', datum: open })} />
      {/* Dagen die al geweest zijn staan alleen in de strook, tot je ze kiest. */}
      <ol className="week-plan" aria-labelledby="h-week">
        {dagen.filter(d => d.datum >= vandaag || d.datum === open).map(({ datum, afspraken }) => {
          const isOpen = datum === open, taken = takenVan(datum);
          return (
            <li key={datum} id={`plan-${datum}`} className={'week-plan-dag' + (isOpen ? ' open' : '')}>
              {isOpen ? (
                <>
                  <h3>{datum === vandaag && 'Vandaag · '}{datum === vandaag ? langeDatum(datum) : langeDatumHoofdletter(datum)}</h3>
                  {afspraken.length > 0 && (
                    <ul className="lijst compact">
                      {afspraken.map(a => <AfspraakRij key={a.id} a={a} compact voorbij={datum < vandaag || (datum === vandaag && isVoorbij(a, o.nu))} />)}
                    </ul>
                  )}
                  {taken.length > 0 && (
                    <ul className="lijst compact" aria-label="Taken">
                      {metGroep(taken, vandaag).map(({ taak, groep }) => <TaakRij key={taak.id} t={taak} teLaat={groep === 'te-laat'} extra={groep === 'te-laat' ? taakLabel(taak, groep, vandaag) : undefined} />)}
                    </ul>
                  )}
                  {!afspraken.length && !taken.length && leeg && <p className="stil-tekst">{leeg}.</p>}
                </>
              ) : (
                <>
                  <button type="button" className="week-plan-datum" onClick={() => kies(datum)} aria-label={`${langeDatum(datum)} openen`}>
                    <span>{weekdagKort(datum)}</span><strong>{vanDatum(datum).getDate()}</strong>
                  </button>
                  <div className="week-plan-pillen">
                    {afspraken.slice(0, PER_DAG).map(a => (
                      <button key={a.id} type="button" className="week-pil" onClick={() => app.openItem(a.id)} aria-label={`${afspraakNaam(a, o.ik)}. Openen`}
                        style={{ '--kleur': lidKleur(a.wie, app.lid) ?? 'var(--accent)' } as CSSProperties}>
                        {a.start && <span>{a.start}</span>}<span className="week-pil-titel">{titelVoor(a, o.ik)}</span>
                      </button>
                    ))}
                    {(afspraken.length > PER_DAG || taken.length > 0) && (
                      <button type="button" className="link week-plan-meer" onClick={() => kies(datum)}>
                        {[afspraken.length > PER_DAG && `Nog ${afspraken.length - PER_DAG}`, taken.length > 0 && (taken.length === 1 ? '1 taak' : `${taken.length} taken`)].filter(Boolean).join(' · ')}
                      </button>
                    )}
                    {!afspraken.length && !taken.length && <span className="week-plan-vrij">{leeg}</span>}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {toon.taken && <div className="taken-onder"><TakenRest o={o} rest={o.restBuiten(dagen.map(d => d.datum))} weekWoord="komende 7 dagen" altijd /><Afgerond o={o} /></div>}
      <Doorkijk o={o} />
      <Verder o={o} />
    </>
  );
}
