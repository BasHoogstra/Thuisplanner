import { useState, type CSSProperties } from 'react';
import { IcLinks, IcMensen, IcPijl, IcPlus, IcVink } from '../../components/Iconen';
import { Venster } from '../../components/Venster';
import { Weekstrip } from '../../components/Weekstrip';
import { ZonderDatum } from '../../components/ZonderDatum';
import { MAANDEN, periode } from '../../lib/agenda';
import { useBreed } from '../../lib/breedte';
import { useApp, type AgendaBeeld } from '../../lib/context';
import { langeDatum, langeDatumHoofdletter, plusDagen, vanDatum, weekdagKort } from '../../lib/datum';
import { filterKeuzes, zelfdeFilter } from '../../lib/filter';
import { plusMaanden } from '../../lib/kalender';
import { useVeeg } from '../../lib/veeg';
import { LijstWeergave } from './LijstWeergave';
import { MaandWeergave } from './MaandWeergave';
import { RasterWeergave } from './RasterWeergave';
import { TakenWeergave } from './TakenWeergave';

type WeergaveA = Exclude<AgendaBeeld, 'week'>;
const WEERGAVEN: { id: WeergaveA; label: string; sub: string }[] = [
  { id: 'maand', label: 'Maand', sub: 'De hele maand in één overzicht' },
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
  const { agenda, zetAgenda, vandaag, openToevoegen } = useApp();
  const { datum } = agenda;
  const weergave: WeergaveA = agenda.weergave === 'week' ? 'maand' : agenda.weergave;
  const breed = useBreed();
  const [venster, zetVenster] = useState<'weergave' | 'filter' | null>(null);
  const opDag = weergave === 'dag' || weergave === 'meerdaags';
  const huidig = WEERGAVEN.find(w => w.id === weergave)!;
  const maand = vanDatum(datum), maandNaam = MAANDEN[maand.getMonth()] + (maand.getFullYear() === vanDatum(vandaag).getFullYear() ? '' : ` ${maand.getFullYear()}`);
  const naarVandaag = weergave !== 'taken' && datum !== vandaag;
  const dagen = Array.from({ length: weergave === 'meerdaags' ? (breed ? 4 : 2) : 1 }, (_, n) => plusDagen(datum, n));
  const dagNaam = (d: string) => langeDatumHoofdletter(d).split(' ').slice(0, 2).join(' ');   // "Zaterdag 10"; de maand staat erboven
  const kort = (d: string) => `${weekdagKort(d)} ${vanDatum(d).getDate()}`;
  const veegWeek = useVeeg(n => zetAgenda({ datum: plusDagen(datum, 7 * n) }));
  const veegDag = useVeeg(n => zetAgenda({ datum: plusDagen(datum, n) }));
  const wisselVandaag = () => { zetAgenda({ datum: vandaag }); window.scrollTo({ top: 0 }); };

  return (
    <div className={'scherm scherm-breed agenda agenda-a' + (weergave === 'dag' || weergave === 'lijst' ? ' smal' : '')}>
      <header className={'kop agenda-kop' + (opDag ? ' met-strip' : '')}>
        <h1 className="sr-only">Agenda</h1>
        <div className="agenda-titelrij">
          {weergave === 'maand' ? (
            <div className="week-balk">
              <p className="week-titel" aria-live="polite"><span>{periode('maand', datum, vandaag).titel}</span></p>
              <button type="button" className="icoonknop" onClick={() => zetAgenda({ datum: plusMaanden(datum, -1) })} aria-label="Vorige maand"><IcLinks /></button>
              <button type="button" className="icoonknop" onClick={() => zetAgenda({ datum: plusMaanden(datum, 1) })} aria-label="Volgende maand"><IcPijl /></button>
            </div>
          ) : weergave === 'taken' ? <p className="week-titel"><span>Taken</span></p> : (
            <button type="button" className="terug-maand" onClick={() => zetAgenda({ weergave: 'maand' })} aria-label={`Terug naar de maand ${maandNaam}`}>
              <IcLinks width={20} height={20} />{maandNaam}
            </button>
          )}
          {breed && naarVandaag && <button type="button" className="keuze klein naar-vandaag" onClick={wisselVandaag} aria-label="Naar vandaag">Vandaag</button>}
          <FilterKnop open={() => zetVenster('filter')} />
          <button type="button" className="weergave-knop" aria-haspopup="dialog" aria-label={`Weergave: ${huidig.label}`} onClick={() => zetVenster('weergave')}>
            {huidig.label} <IcPijl className="weergave-pijl" width={16} height={16} />
          </button>
        </div>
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

      {weergave === 'maand' && <MaandWeergave />}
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
          keuzes={WEERGAVEN.map(w => ({ ...w, aan: w.id === weergave, kies: () => { zetAgenda({ weergave: w.id }); window.scrollTo({ top: 0 }); } }))} />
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
      keuzes={filterKeuzes(huishouden.leden).map(k => ({ id: k.id, label: k.naam, kleur: k.kleur, aan: zelfdeFilter(agenda.filter, k.filter), kies: () => zetAgenda({ filter: k.filter }) }))} />
  );
}

interface Keuze { id: string; label: string; sub?: string; kleur?: string; aan: boolean; kies: () => void }

/** Een venster met één keuze per regel; kiezen sluit het venster. */
function KeuzeVenster({ titel, keuzes, sluit }: { titel: string; keuzes: Keuze[]; sluit: () => void }) {
  return (
    <Venster titel={titel} sluit={sluit}>
      <ul className="lijst">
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
    </Venster>
  );
}
