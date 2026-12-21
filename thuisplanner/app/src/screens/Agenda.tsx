import { useLayoutEffect, useState } from 'react';
import { IcLinks, IcPijl, IcVink } from '../components/Iconen';
import { Venster } from '../components/Venster';
import { Weekstrip } from '../components/Weekstrip';
import { ZonderDatum } from '../components/ZonderDatum';
import { periode, stapDatum, stapWeek } from '../lib/agenda';
import { useBreed } from '../lib/breedte';
import { useApp, type AgendaWeergave } from '../lib/context';
import { langeDatum, vanDatum, weekdagKort } from '../lib/datum';
import { filterKeuzes, zelfdeFilter } from '../lib/filter';
import { AgendaA } from './agenda/AgendaA';
import { DagWeergave } from './agenda/DagWeergave';
import { MaandWeergave } from './agenda/MaandWeergave';
import { TakenWeergave } from './agenda/TakenWeergave';
import { WeekWeergave } from './agenda/WeekWeergave';

// Agenda 2.0: wat er in de agenda staat (periode, dag, taken) komt uit lib/agenda.ts. Dit scherm en de bestanden in
// screens/agenda/ tonen het alleen, zodat een tweede weergave dezelfde regels gebruikt.
const WEERGAVEN: { id: AgendaWeergave; label: string; sub: string }[] = [
  { id: 'dag', label: 'Dag', sub: 'Eén dag, met alles erop' },
  { id: 'week', label: 'Week', sub: 'Maandag tot en met zondag' },
  { id: 'maand', label: 'Maand', sub: 'De hele maand in één overzicht' },
  { id: 'taken', label: 'Taken', sub: 'Te laat, vandaag, later en zonder datum' },
];

export function Agenda() {
  const { agenda, agendaStijl } = useApp();
  // NaarBoven staat bewust vóór de weergave: de weeklijst en de doorlopende maand zoeken daarna zelf hun plek op.
  // "Met de dag eronder" is een ander scherm dan de doorlopende maand, al heten ze allebei Maand.
  return <><NaarBoven bij={agenda.weergave + (agenda.maandModus === 'dag' ? '-dag' : '')} />{agendaStijl === 'a' ? <AgendaA /> : <AgendaB />}</>;
}

/** Elke andere weergave begint bovenaan, langs welke knop je ook komt. Een andere dag binnen dezelfde weergave scrolt niet. */
function NaarBoven({ bij }: { bij: string }) {
  // Accolades: window.scrollTo geeft in Chrome 159 een Promise terug, en een effect mag alleen een opruimfunctie teruggeven.
  useLayoutEffect(() => { window.scrollTo({ top: 0 }); }, [bij]);
  return null;
}

function AgendaB() {
  const { agenda, zetAgenda, vandaag } = useApp();
  const { datum } = agenda;
  const weergave: AgendaWeergave = agenda.weergave === 'meerdaags' || agenda.weergave === 'lijst' ? 'dag' : agenda.weergave;   // alleen in A
  // Variant B (besluit van 13 december 2026, K1): op iPhone en tablet één regel met de periode en één weergaveknop, daaronder
  // het gezinsfilter met één tik. Op de laptop is er ruimte voor de vier weergaven naast elkaar.
  const breed = useBreed();
  const [kiest, zetKiest] = useState(false);
  const weekLijst = weergave === 'week' && !breed;
  const stap = (n: number) => zetAgenda({ datum: weekLijst ? stapWeek(datum, n, vandaag) : stapDatum(weergave, datum, n) });
  const { titel, sub, isNu, eenheid } = periode(weergave, datum, vandaag);
  // In de maand op iPhone en tablet hoort er een gekozen dag bij: dan is vandaag ook binnen deze maand één tik weg.
  const naarVandaag = weergave !== 'taken' && (weergave === 'maand' && !breed ? datum !== vandaag : !isNu);
  const huidig = WEERGAVEN.find(w => w.id === weergave)!;

  return (
    <div className="scherm scherm-breed agenda">
      <header className={'kop agenda-kop' + (weekLijst ? ' met-strip' : '')}>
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
            <button type="button" className="weergave-knop" aria-haspopup="dialog" aria-label={`Weergave: ${huidig.label}`} onClick={() => zetKiest(true)}>
              {huidig.label} <IcPijl className="weergave-pijl" width={16} height={16} />
            </button>
          )}
        </div>
        <div className="agenda-balk">
          {breed && (
            <div className="agenda-weergaven">
              <div className="segment klein vier" role="tablist" aria-label="Weergave">
                {WEERGAVEN.map(w => (
                  <button key={w.id} type="button" role="tab" aria-selected={weergave === w.id}
                    className={'segment-knop' + (weergave === w.id ? ' aan' : '')} onClick={() => zetAgenda({ weergave: w.id })}>
                    {w.label}
                  </button>
                ))}
              </div>
              {naarVandaag && (
                <button type="button" className="keuze klein naar-vandaag" onClick={() => zetAgenda({ datum: vandaag })} aria-label="Naar vandaag">Vandaag</button>
              )}
            </div>
          )}
          <WiensAgenda />
        </div>
        {weekLijst && <Weekstrip />}
      </header>

      {weergave === 'dag' && <div className="dag-raster"><DagWeergave /><ZonderDatum zij /></div>}
      {weergave === 'week' && <><WeekWeergave /><ZonderDatum /></>}
      {weergave === 'maand' && <MaandWeergave />}
      {weergave === 'taken' && <TakenWeergave />}

      {/* iPhone en tablet: binnen duimbereik, en alleen als vandaag niet in beeld is. */}
      {!breed && naarVandaag && (
        <button type="button" className="vandaag-zwevend" onClick={() => { zetAgenda({ datum: vandaag }); window.scrollTo({ top: 0 }); }}
          aria-label={`Naar vandaag, ${langeDatum(vandaag)}`}>
          Vandaag · {weekdagKort(vandaag)} {vanDatum(vandaag).getDate()}
        </button>
      )}
      {kiest && (
        <Venster titel="Weergave" sluit={() => zetKiest(false)}>
          <ul className="lijst">
            {WEERGAVEN.map(w => (
              <li key={w.id} className="rij">
                <button type="button" className="rij-knop weergave-keuze" aria-pressed={w.id === weergave}
                  onClick={() => { zetAgenda({ weergave: w.id }); zetKiest(false); }}>
                  <span className="rij-inhoud"><span className="rij-titel">{w.label}</span><span className="rij-sub">{w.sub}</span></span>
                  {w.id === weergave && <IcVink className="weergave-gekozen" />}
                </button>
              </li>
            ))}
          </ul>
        </Venster>
      )}
    </div>
  );
}

/** Het gezinsfilter (A6, K4): iedereen, de kinderen samen of één lid, met één tik. Nog een tik op de keuze zet het uit. */
function WiensAgenda() {
  const { agenda, zetAgenda, huishouden } = useApp();
  const keuzes = filterKeuzes(huishouden.leden);
  if (!keuzes.length) return null;
  return (
    <div className="filter-rij" role="group" aria-label="Wiens agenda">
      {keuzes.map(k => {
        const aan = zelfdeFilter(agenda.filter, k.filter);
        return (
          <button key={k.id} type="button" className={'keuze klein' + (aan ? ' aan' : '')} aria-pressed={aan}
            onClick={() => zetAgenda({ filter: aan ? null : k.filter })}>
            {k.kleur && <span className="stip" style={{ background: k.kleur }} aria-hidden="true" />}{k.naam}
          </button>
        );
      })}
    </div>
  );
}
