import { useState } from 'react';
import { IcPlus } from '../../components/Iconen';
import { WeekAfspraakRij, WeekTaakRij } from '../../components/Rijen';
import { RestVanDeWeek, Weekstrip } from '../../components/Weekstrip';
import { dagBeeld, weekDagen } from '../../lib/agenda';
import { useBreed } from '../../lib/breedte';
import { useApp } from '../../lib/context';
import { langeDatum, vanDatum, weekdagKort } from '../../lib/datum';
import type { Datum } from '../../lib/types';
import { VakantieRegel } from './VakantieRegel';

/**
 * Week (KG-3). Laptop: maandag t/m zondag naast elkaar (D6, tot stap 5). iPhone en tablet (A2/A3): de weekstrip, daaronder
 * de gekozen dag (agenda.datum) en de rest van de week. Een dag ziet er in beide hetzelfde uit (WeekDag).
 */
export function WeekWeergave() {
  const breed = useBreed();
  const { agenda } = useApp();
  // A7: afgeronde taken staan per dag ingeklapt; dit zijn de dagen die de gebruiker heeft opengeklapt.
  const [klaarOpen, zetKlaarOpen] = useState<ReadonlySet<Datum>>(new Set());
  const wisselKlaar = (d: Datum) => zetKlaarOpen(oud => { const s = new Set(oud); if (!s.delete(d)) s.add(d); return s; });
  const dagen = weekDagen(agenda.datum);
  if (breed) {
    return <div className="week">{dagen.map(d => <WeekDag key={d} datum={d} klaarOpen={klaarOpen.has(d)} wisselKlaar={wisselKlaar} />)}</div>;
  }
  return (
    <div className="week-mobiel">
      <Weekstrip dagen={dagen} />
      <div className="week">
        <WeekDag datum={agenda.datum} klaarOpen={klaarOpen.has(agenda.datum)} wisselKlaar={wisselKlaar} />
      </div>
      <RestVanDeWeek dagen={dagen} />
    </div>
  );
}

/** Eén dag in de week: de dagkop (opent het dagoverzicht), de + van die dag, en compacte rijen met afgerond ingeklapt. */
function WeekDag({ datum, klaarOpen, wisselKlaar }: { datum: Datum; klaarOpen: boolean; wisselKlaar: (d: Datum) => void }) {
  const { agenda, zetAgenda, staat, vandaag, nu, openToevoegen } = useApp();
  const { afspraken, taken, klaar, leeg, isVandaag, verleden, voorbij } = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
  return (
    <section className={'week-dag' + (isVandaag ? ' vandaag' : '') + (verleden ? ' verleden' : '') + (leeg ? ' leeg' : '')}
      aria-label={langeDatum(datum) + (isVandaag ? ', vandaag' : '')}>
      <div className="week-dag-kop">
        <h2>
          <button type="button" className="dag-knop" onClick={() => zetAgenda({ weergave: 'dag', datum })}
            aria-label={`Dagoverzicht ${langeDatum(datum)}`}>
            <span className="week-dag-naam">{weekdagKort(datum)}</span>
            <span className="week-dag-nr">{vanDatum(datum).getDate()}</span>
            {isVandaag && <span className="week-dag-vandaag">vandaag</span>}
          </button>
        </h2>
        {leeg && <span className="week-leeg">Niets gepland</span>}
        <button type="button" className="icoonknop klein stil-plus" onClick={() => openToevoegen(undefined, datum)}
          aria-label={`Toevoegen op ${langeDatum(datum)}`}>
          <IcPlus width={16} height={16} />
        </button>
      </div>
      <VakantieRegel datum={datum} />
      {(afspraken.length > 0 || taken.length > 0) && (
        <ul className="lijst week-lijst">
          {afspraken.map(a => <WeekAfspraakRij key={a.id} a={a} voorbij={voorbij(a)} />)}
          {taken.filter(t => !t.klaar).map(t => <WeekTaakRij key={t.id} t={t} />)}
          {klaar.length > 0 && (
            <li className="week-afgerond">
              <button type="button" className="link afgerond-knop" aria-expanded={klaarOpen} onClick={() => wisselKlaar(datum)}
                aria-label={`${klaar.length} afgerond op ${langeDatum(datum)}, ${klaarOpen ? 'verbergen' : 'tonen'}`}>
                {klaar.length} afgerond
              </button>
            </li>
          )}
          {klaarOpen && klaar.map(t => <WeekTaakRij key={t.id} t={t} />)}
        </ul>
      )}
    </section>
  );
}
