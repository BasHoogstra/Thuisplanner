import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { IcLinks, IcMensen, IcPijl, IcPlus, IcVink } from '../../components/Iconen';
import { Venster } from '../../components/Venster';
import { Weekstrip } from '../../components/Weekstrip';
import { ZonderDatum } from '../../components/ZonderDatum';
import { MAANDEN, periode } from '../../lib/agenda';
import { useBreed } from '../../lib/breedte';
import { useApp, type AgendaBeeld, type MaandModus } from '../../lib/context';
import { langeDatum, langeDatumHoofdletter, plusDagen, vanDatum, weekdagKort } from '../../lib/datum';
import { filterKeuzes, zelfdeFilter } from '../../lib/filter';
import { maandBegin, plusMaanden } from '../../lib/kalender';
import { useVeeg } from '../../lib/veeg';
import { LijstWeergave } from './LijstWeergave';
import { MaandDoorlopend, type MaandDoel } from './MaandDoorlopend';
import { MaandWeergave } from './MaandWeergave';
import { RasterWeergave } from './RasterWeergave';
import { TakenVormKnop } from './TakenVormen';
import { TakenWeergave } from './TakenWeergave';

type WeergaveA = Exclude<AgendaBeeld, 'week'>;
const MAAND: { id: MaandModus; label: string; sub: string }[] = [
  { id: 'compact', label: 'Compact', sub: 'Een stip op dagen met iets erop' },
  { id: 'gestapeld', label: 'Gestapeld', sub: 'Een balkje per afspraak' },
  { id: 'details', label: 'Details', sub: 'De titels in de maand' },
  { id: 'dag', label: 'Met de dag eronder', sub: 'Eén maand, met de gekozen dag' },
];
const WEERGAVEN: { id: WeergaveA; label: string; sub: string }[] = [
  { id: 'dag', label: 'Dag', sub: 'Eén dag met de uren' },
  { id: 'meerdaags', label: 'Meerdaags', sub: 'Een paar dagen naast elkaar' },
  { id: 'lijst', label: 'Lijst', sub: 'Alleen de dagen met iets erop' },
  { id: 'taken', label: 'Taken', sub: 'Te laat, vandaag, later en zonder datum' },
];

/**
 * Agenda 2.0, variant A (besluit van 15 december 2026: naast B, als persoonlijke voorkeur): de opbouw van Apple Agenda. Van
 * de maand naar de dag en met één tik terug. A kent geen week; wie "Week" als standaard heeft, begint in de maand.
 */
export function AgendaA() {
  const { agenda, zetAgenda, vandaag, openToevoegen, uiterlijk } = useApp();
  const { datum } = agenda;
  const weergave: WeergaveA = agenda.weergave === 'week' ? 'maand' : agenda.weergave;
  const breed = useBreed();
  const [venster, zetVenster] = useState<'weergave' | 'filter' | null>(null);
  const opDag = weergave === 'dag' || weergave === 'meerdaags';
  const naam = weergave === 'maand' ? 'Maand' : WEERGAVEN.find(w => w.id === weergave)!.label;
  // Op de laptop staan de titels al in de maand; "Met de dag eronder" is er voor iPhone en tablet.
  const gekozen = agenda.maandModus ?? (breed ? 'details' : 'compact');
  const modus = breed && gekozen === 'dag' ? 'details' : gekozen;
  const doorlopend = weergave === 'maand' && modus !== 'dag';
  const [doel, zetDoel] = useState<MaandDoel>(() => ({ maand: maandBegin(datum) }));
  const [zicht, zetZicht] = useState(() => maandBegin(datum));
  const maandNu = doorlopend ? zicht : maandBegin(datum);
  // Buiten de doorlopende maand volgt die de datum. Zo klopt ze ook als ze vanzelf verschijnt, zonder keuze in het venster:
  // "Met de dag eronder" wordt Details als je een tablet draait.
  if (!doorlopend && zicht !== maandNu) { zetZicht(maandNu); zetDoel({ maand: maandNu }); }
  const maandTitel = periode('maand', maandNu, vandaag).titel;
  const naarMaand = (m: string) => { if (doorlopend) zetDoel({ maand: m }); else zetAgenda({ datum: m }); };
  // De datum die hoort bij de bekeken maand: de gekozen dag als die erin valt, anders vandaag of de eerste van de maand. De
  // datum volgt pas bij het verlaten van de doorlopende maand; bij elke maand tijdens het scrollen zou alles opnieuw tekenen.
  const bekeken = !doorlopend || zicht === maandBegin(datum) ? datum : zicht === maandBegin(vandaag) ? vandaag : zicht;
  const laatste = useRef(bekeken);
  useEffect(() => { laatste.current = bekeken; }, [bekeken]);
  // Naar een ander hoofdscherm, of een tablet draaien (breed wisselt dan van maandscherm).
  useEffect(() => () => zetAgenda({ datum: laatste.current }), [zetAgenda, breed]);
  const openMaand = (m: MaandModus) => { zetDoel({ maand: maandBegin(bekeken) }); zetAgenda({ weergave: 'maand', maandModus: m, datum: bekeken }); };
  const maand = vanDatum(datum), maandNaam = MAANDEN[maand.getMonth()] + (maand.getFullYear() === vanDatum(vandaag).getFullYear() ? '' : ` ${maand.getFullYear()}`);
  const naarVandaag = weergave !== 'taken' && (doorlopend ? zicht !== maandBegin(vandaag) : datum !== vandaag);
  const dagen = Array.from({ length: weergave === 'meerdaags' ? (breed ? 4 : 2) : 1 }, (_, n) => plusDagen(datum, n));
  const dagNaam = (d: string) => langeDatumHoofdletter(d).split(' ').slice(0, 2).join(' ');   // "Zaterdag 10"; de maand staat erboven
  const kort = (d: string) => `${weekdagKort(d)} ${vanDatum(d).getDate()}`;
  const veegWeek = useVeeg(n => zetAgenda({ datum: plusDagen(datum, 7 * n) }));
  const veegDag = useVeeg(n => zetAgenda({ datum: plusDagen(datum, n) }));
  const wisselVandaag = () => { zetAgenda({ datum: vandaag }); if (doorlopend) zetDoel({ maand: maandBegin(vandaag) }); else window.scrollTo({ top: 0 }); };

  return (
    <div className={'scherm scherm-breed agenda agenda-a' + (weergave === 'dag' || weergave === 'lijst' ? ' smal' : '')}>
      <header className={'kop agenda-kop' + (doorlopend ? ' met-strip doorlopend' : opDag ? ' met-strip' : '')}>
        <h1 className="sr-only">Agenda</h1>
        <div className="agenda-titelrij">
          {weergave === 'maand' ? (
            <div className="week-balk">
              <p className="week-titel" aria-live={doorlopend ? undefined : 'polite'}>
                {/* iPhone en tablet: de korte naam, want de pijlen en knoppen staan op dezelfde regel. */}
                {breed ? <span>{maandTitel}</span> : <><b aria-hidden="true">{maandTitel.slice(0, 3)}<span className="maand-jaar"> {maandTitel.slice(-4)}</span></b><i className="sr-only">{maandTitel}</i></>}
              </p>
              <button type="button" className="icoonknop" onClick={() => naarMaand(plusMaanden(maandNu, -1))} aria-label="Vorige maand"><IcLinks /></button>
              <button type="button" className="icoonknop" onClick={() => naarMaand(plusMaanden(maandNu, 1))} aria-label="Volgende maand"><IcPijl /></button>
            </div>
          ) : weergave === 'taken' ? <p className="week-titel"><span>Taken</span></p> : (
            <button type="button" className="terug-maand" onClick={() => openMaand(gekozen)} aria-label={`Terug naar de maand ${maandNaam}`}>
              <IcLinks width={20} height={20} />{maandNaam}
            </button>
          )}
          {breed && naarVandaag && <button type="button" className="keuze klein naar-vandaag" onClick={wisselVandaag} aria-label="Naar vandaag">Vandaag</button>}
          {weergave === 'taken' && <TakenVormKnop />}
          {/* De andere weergaven van Taken hebben het gezinsfilter zelf boven de lijst. */}
          {!(weergave === 'taken' && uiterlijk && uiterlijk.uiterlijk.taken !== 'lijst') && <FilterKnop open={() => zetVenster('filter')} />}
          <button type="button" className="weergave-knop" aria-haspopup="dialog" aria-label={`Weergave: ${naam}`} onClick={() => zetVenster('weergave')}>
            {naam} <IcPijl className="weergave-pijl" width={16} height={16} />
          </button>
        </div>
        {doorlopend && (
          <div className="maand-dagnamen" aria-hidden="true">{['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(d => <span key={d}>{d}</span>)}</div>
        )}
        {opDag && (
          <>
            <div {...veegWeek}><Weekstrip /></div>
            <div className="dag-regel">
              <button type="button" className="icoonknop stil-plus" onClick={() => zetAgenda({ datum: plusDagen(datum, -1) })} aria-label="Vorige dag"><IcLinks /></button>
              <p aria-live="polite">{dagen.length > 1 ? `${kort(datum)} – ${kort(dagen[dagen.length - 1])}` : dagNaam(datum)}{dagen.length === 1 && datum === vandaag && <span className="week-dag-vandaag">vandaag</span>}</p>
              <button type="button" className="icoonknop stil-plus" onClick={() => zetAgenda({ datum: plusDagen(datum, 1) })} aria-label="Volgende dag"><IcPijl /></button>
              <button type="button" className="icoonknop stil-plus" onClick={() => openToevoegen(undefined, datum)} aria-label={`Toevoegen op ${langeDatum(datum)}`}><IcPlus width={18} height={18} /></button>
            </div>
            {dagen.length > 1 && (
              <div className="raster-dagen" style={{ '--dagen': dagen.length } as CSSProperties}>
                {dagen.map(d => <h2 key={d} className={d === vandaag ? 'vandaag' : undefined}>{dagNaam(d)}</h2>)}
              </div>
            )}
          </>
        )}
      </header>

      {doorlopend && <MaandDoorlopend doel={doel} modus={modus} zicht={zetZicht} />}
      {weergave === 'maand' && !doorlopend && <MaandWeergave />}
      {weergave === 'dag' && <div {...veegDag}><RasterWeergave dagen={dagen} /><ZonderDatum /></div>}
      {weergave === 'meerdaags' && <div {...veegDag}><RasterWeergave dagen={dagen} /></div>}
      {weergave === 'lijst' && <LijstWeergave key={datum} />}
      {weergave === 'taken' && <TakenWeergave />}

      {!breed && naarVandaag && (
        <button type="button" className="vandaag-zwevend" onClick={wisselVandaag} aria-label={`Naar vandaag, ${langeDatum(vandaag)}`}>
          Vandaag · {kort(vandaag)}
        </button>
      )}
      {venster === 'weergave' && (
        <KeuzeVenster titel="Weergave" sluit={() => zetVenster(null)}
          groepen={[
            { kop: 'Maand', keuzes: MAAND.filter(m => !breed || m.id !== 'dag').map(m => ({ ...m, aan: weergave === 'maand' && m.id === modus, kies: () => openMaand(m.id) })) },
            { kop: 'Dagen en taken', keuzes: WEERGAVEN.map(w => ({ ...w, aan: w.id === weergave, kies: () => zetAgenda({ weergave: w.id, datum: bekeken }) })) },
          ]} />
      )}
      {venster === 'filter' && <FilterVenster sluit={() => zetVenster(null)} />}
    </div>
  );
}

/** Het gezinsfilter achter één knop: gevuld als er een keuze aan staat, met de keuze in de naam. */
function FilterKnop({ open }: { open: () => void }) {
  const { agenda, huishouden } = useApp();
  const keuzes = filterKeuzes(huishouden.leden);
  if (!keuzes.length) return null;
  const naam = keuzes.find(k => zelfdeFilter(agenda.filter, k.filter))?.naam ?? 'Een paar leden';
  return (
    <button type="button" className={'icoonknop filter-knop' + (agenda.filter === null ? '' : ' aan')} aria-haspopup="dialog" aria-label={`Wiens agenda: ${naam}`} onClick={open}>
      <IcMensen />
    </button>
  );
}

function FilterVenster({ sluit }: { sluit: () => void }) {
  const { agenda, zetAgenda, huishouden } = useApp();
  return (
    <KeuzeVenster titel="Wiens agenda" sluit={sluit}
      groepen={[{ keuzes: filterKeuzes(huishouden.leden).map(k => ({ id: k.id, label: k.naam, kleur: k.kleur, aan: zelfdeFilter(agenda.filter, k.filter), kies: () => zetAgenda({ filter: k.filter }) })) }]} />
  );
}

interface Keuze { id: string; label: string; sub?: string; kleur?: string; aan: boolean; kies: () => void }

/** Een venster met één keuze per regel; kiezen sluit het venster. */
function KeuzeVenster({ titel, groepen, sluit }: { titel: string; groepen: { kop?: string; keuzes: Keuze[] }[]; sluit: () => void }) {
  return (
    <Venster titel={titel} sluit={sluit}>
      {groepen.map(({ kop, keuzes }) => <Fragment key={kop ?? titel}>
      {kop && <h3 className="sectie-kop keuze-kop">{kop}</h3>}
      <ul className="lijst" aria-label={kop ?? titel}>
        {keuzes.map(k => (
          <li key={k.id} className="rij">
            <button type="button" className="rij-knop weergave-keuze" aria-pressed={k.aan} onClick={() => { k.kies(); sluit(); }}>
              {k.kleur && <span className="stip" style={{ background: k.kleur }} aria-hidden="true" />}
              <span className="rij-inhoud"><span className="rij-titel">{k.label}</span>{k.sub && <span className="rij-sub">{k.sub}</span>}</span>
              {k.aan && <IcVink className="weergave-gekozen" />}
            </button>
          </li>
        ))}
      </ul>
      </Fragment>)}
    </Venster>
  );
}
