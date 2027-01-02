import { useLayoutEffect, useState } from 'react';
import { IcLinks, IcPijl, IcVink } from '../components/Iconen';
import { Venster } from '../components/Venster';
import { Weekstrip } from '../components/Weekstrip';
import { ZonderDatum } from '../components/ZonderDatum';
import { aantalInMaand, periode, stapDatum, stapWeek } from '../lib/agenda';
import { useBreed } from '../lib/breedte';
import { useApp, type AgendaWeergave } from '../lib/context';
import { langeDatum, vanDatum, weekdagKort } from '../lib/datum';
import { filterKeuzes, zelfdeFilter } from '../lib/filter';
import { leesVoorkeur, zetVoorkeur } from '../lib/vakantie';
import { AgendaA } from './agenda/AgendaA';
import { DagWeergave } from './agenda/DagWeergave';
import { MaandWeergave } from './agenda/MaandWeergave';
import { TakenVormKnop } from './agenda/TakenVormen';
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
  const { agenda, zetAgenda, vandaag, staat, uiterlijk } = useApp();
  const { datum } = agenda;
  const weergave: AgendaWeergave = agenda.weergave === 'meerdaags' || agenda.weergave === 'lijst' ? 'dag' : agenda.weergave;   // alleen in A
  // Op iPhone en tablet: de periode, en daaronder twee compacte uitklapmenu's voor de weergave en wiens agenda (premium-upgrade,
  // opdracht Bas van 28 december 2026; vervangt de rij filterknoppen van K4). Op de laptop is er ruimte om alles te tonen.
  const breed = useBreed();
  const [kiest, zetKiest] = useState<HTMLElement | null>(null);
  // Een keuze voor dit toestel: onder de kalender alleen de gekozen dag, of ook de rest van de maand.
  const [metLijst, zetMetLijst] = useState(() => leesVoorkeur('maandlijst') !== 'uit');
  const kiesLijst = (aan: boolean) => { zetMetLijst(aan); zetVoorkeur('maandlijst', aan ? 'aan' : 'uit'); zetKiest(null); };
  const weekLijst = weergave === 'week' && !breed;
  const stap = (n: number) => zetAgenda({ datum: weekLijst ? stapWeek(datum, n, vandaag) : stapDatum(weergave, datum, n) });
  const { titel, sub: periodeSub, isNu, eenheid } = periode(weergave, datum, vandaag);
  const inMaand = weergave === 'maand' ? aantalInMaand(staat.items, datum, agenda.filter) : 0;
  const sub = weergave !== 'maand' ? periodeSub : !inMaand ? 'Nog geen afspraken' : `${inMaand} ${inMaand === 1 ? 'afspraak' : 'afspraken'}`;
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
          ) : <><p className="week-titel"><span>Taken</span></p><TakenVormKnop /></>}
        </div>
        <div className="agenda-balk">
          {!breed && (
            <button type="button" className="weergave-knop" aria-haspopup="dialog" aria-label={`Weergave: ${huidig.label}`} onClick={e => zetKiest(e.currentTarget)}>
              {huidig.label} <IcPijl className="weergave-pijl" width={16} height={16} />
            </button>
          )}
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
          {/* De andere weergaven van Taken hebben het gezinsfilter zelf boven de lijst. */}
          {!(weergave === 'taken' && uiterlijk && uiterlijk.uiterlijk.taken !== 'lijst') && (breed ? <WiensAgenda /> : <WiensAgendaMenu />)}
        </div>
        {weekLijst && <Weekstrip />}
      </header>

      {weergave === 'dag' && <div className="dag-raster"><DagWeergave /><ZonderDatum zij /></div>}
      {weergave === 'week' && <><WeekWeergave /><ZonderDatum /></>}
      {weergave === 'maand' && <><MaandWeergave metLijst={metLijst} /><ZonderDatum /></>}
      {weergave === 'taken' && <TakenWeergave />}

      {/* iPhone en tablet: binnen duimbereik, en alleen als vandaag niet in beeld is. */}
      {!breed && naarVandaag && (
        <button type="button" className="vandaag-zwevend" onClick={() => { zetAgenda({ datum: vandaag }); window.scrollTo({ top: 0 }); }}
          aria-label={`Naar vandaag, ${langeDatum(vandaag)}`}>
          Vandaag · {weekdagKort(vandaag)} {vanDatum(vandaag).getDate()}
        </button>
      )}
      {kiest && (
        <Venster titel="Weergave" sluit={() => zetKiest(null)} bij={kiest}>
          <ul className="lijst">
            {WEERGAVEN.map(w => (
              <li key={w.id} className="rij">
                <button type="button" className="rij-knop weergave-keuze" aria-pressed={w.id === weergave}
                  onClick={() => { zetAgenda({ weergave: w.id }); zetKiest(null); }}>
                  <span className="rij-inhoud"><span className="rij-titel">{w.label}</span><span className="rij-sub">{w.sub}</span></span>
                  {w.id === weergave && <IcVink className="weergave-gekozen" />}
                </button>
              </li>
            ))}
          </ul>
          {weergave === 'maand' && (
            <div className="menu-groep" role="group" aria-label="Onder de kalender">
              <p className="veld-label">Onder de kalender</p>
              <div className="segment twee">
                <button type="button" className={'segment-knop' + (metLijst ? '' : ' aan')} aria-pressed={!metLijst} onClick={() => kiesLijst(false)}>Gekozen dag</button>
                <button type="button" className={'segment-knop' + (metLijst ? ' aan' : '')} aria-pressed={metLijst} onClick={() => kiesLijst(true)}>Hele maand</button>
              </div>
            </div>
          )}
        </Venster>
      )}
    </div>
  );
}

/** iPhone en tablet: wiens agenda, als compact uitklapmenu. De knop zegt altijd wat er nu te zien is. */
function WiensAgendaMenu() {
  const { agenda, zetAgenda, huishouden } = useApp();
  const [open, zetOpen] = useState<HTMLElement | null>(null);
  const keuzes = filterKeuzes(huishouden.leden);
  if (!keuzes.length) return null;
  const nu = keuzes.find(k => zelfdeFilter(agenda.filter, k.filter)) ?? keuzes[0];
  const label = nu.filter === null ? 'Ons gezin' : nu.naam;
  return (
    <>
      <button type="button" className={'weergave-knop' + (nu.filter === null ? '' : ' gefilterd')} aria-haspopup="dialog" aria-label={`Wiens agenda: ${nu.naam}`} onClick={e => zetOpen(e.currentTarget)}>
        {nu.kleur && <span className="stip" style={{ background: nu.kleur }} aria-hidden="true" />}<span className="weergave-naam">{label}</span> <IcPijl className="weergave-pijl" width={16} height={16} />
      </button>
      {open && (
        <Venster titel="Wiens agenda" sluit={() => zetOpen(null)} bij={open}>
          <ul className="lijst">
            {keuzes.map(k => (
              <li key={k.id} className="rij">
                <button type="button" className="rij-knop weergave-keuze" aria-pressed={k === nu} onClick={() => { zetAgenda({ filter: k.filter }); zetOpen(null); }}>
                  <span className="stip" style={{ background: k.kleur ?? 'var(--lijn-sterk)' }} aria-hidden="true" />
                  <span className="rij-inhoud"><span className="rij-titel">{k.naam}</span></span>
                  {k === nu && <IcVink className="weergave-gekozen" />}
                </button>
              </li>
            ))}
          </ul>
        </Venster>
      )}
    </>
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
