import { useLayoutEffect, useState } from 'react';
import { IcPlus } from '../../components/Iconen';
import { WeekAfspraakRij, WeekTaakRij } from '../../components/Rijen';
import { toonWeekDag } from '../../components/Weekstrip';
import { dagBeeld, weekDagen } from '../../lib/agenda';
import { useBreed } from '../../lib/breedte';
import { useApp } from '../../lib/context';
import { langeDatum, langeDatumHoofdletter, maandagVan, vanDatum, weekdagKort } from '../../lib/datum';
import type { Datum } from '../../lib/types';
import { VakantieRegel } from './VakantieRegel';

/**
 * Week (KG-3). Laptop: maandag t/m zondag naast elkaar (D6). iPhone en tablet (Agenda 2.0, variant B, K2; vervangt A2/A3):
 * de zeven dagen onder elkaar in één lijst. De weekstrip in de kop brengt een dag bovenin.
 */
export function WeekWeergave() {
  const breed = useBreed();
  const { agenda } = useApp();
  // A7: afgeronde taken staan per dag ingeklapt; dit zijn de dagen die de gebruiker heeft opengeklapt.
  const [klaarOpen, zetKlaarOpen] = useState<ReadonlySet<Datum>>(new Set());
  const wisselKlaar = (d: Datum) => zetKlaarOpen(oud => { const s = new Set(oud); if (!s.delete(d)) s.add(d); return s; });
  const dagen = weekDagen(agenda.datum);
  // Bij het openen en bij een andere week: begin bij de gekozen dag. Een tik in de strip regelt dat zelf.
  const maandag = maandagVan(agenda.datum);
  useLayoutEffect(() => {
    if (!breed) toonWeekDag(agenda.datum);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breed, maandag]);
  return (
    <div className={breed ? 'week' : 'week week-doorlopend'}>
      {dagen.map(d => <WeekDag key={d} datum={d} breed={breed} klaarOpen={klaarOpen.has(d)} wisselKlaar={wisselKlaar} />)}
    </div>
  );
}

/** Eén dag in de week, en de gekozen dag onder de maand: de dagkop (opent het dagoverzicht), de + van die dag, en compacte rijen met afgerond ingeklapt. */
export function WeekDag({ datum, breed, klaarOpen, wisselKlaar }: { datum: Datum; breed: boolean; klaarOpen: boolean; wisselKlaar: (d: Datum) => void }) {
  const { agenda, zetAgenda, staat, vandaag, nu, openToevoegen } = useApp();
  const { afspraken, taken, klaar, leeg, isVandaag, verleden, voorbij } = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
  const klasse = 'week-dag' + (isVandaag ? ' vandaag' : '') + (verleden ? ' verleden' : '') + (leeg ? ' leeg' : '');
  const naam = langeDatum(datum) + (isVandaag ? ', vandaag' : ''), dagNaam = langeDatumHoofdletter(datum).split(' ')[0];
  // Weeklijst: een lege dag is één korte regel tekst zonder knoppen. Kies je hem in de strip, dan komen de dagknop en de + erbij.
  if (!breed && leeg && datum !== agenda.datum) {
    return (
      <section id={`week-${datum}`} className={klasse + ' kort'} aria-label={naam}>
        <h2>{dagNaam} {vanDatum(datum).getDate()}</h2><span className="week-leeg">{isVandaag && '· vandaag '}· niets gepland</span>
      </section>
    );
  }
  return (
    <section id={`week-${datum}`} className={klasse} aria-label={naam}>
      <div className="week-dag-kop">
        <h2>
          <button type="button" className="dag-knop" onClick={() => { window.scrollTo({ top: 0 }); zetAgenda({ weergave: 'dag', datum }); }}
            aria-label={`Dagoverzicht ${langeDatum(datum)}`}>
            <span className="week-dag-naam">{breed ? weekdagKort(datum) : dagNaam}</span>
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
