import type { CSSProperties } from 'react';
import { Afgerond } from '../../components/DagBlok';
import { IcSlot } from '../../components/Iconen';
import { afspraakNaam, lidKleur, WeekAfspraakRij, WeekTaakRij } from '../../components/Rijen';
import { dagBeeld } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { langeDatum } from '../../lib/datum';
import { isBezetVanAnder } from '../../lib/rechten';
import { blokken, minuten, rasterUren, type Blok } from '../../lib/tijdraster';
import type { Datum } from '../../lib/types';
import { VakantieRegel } from './VakantieRegel';

const uurTekst = (u: number) => `${String(u).padStart(2, '0')}:00`;

/**
 * Dag en Meerdaags (Agenda 2.0, variant A): bovenaan wat geen tijd heeft (vakantie, hele dag, taken), daaronder de uren met
 * een blok per afspraak. De dagnamen bij Meerdaags staan in de vaste kop. Vandaag heeft een lijn op de tijd van nu. Afspraken die elkaar raken staan naast elkaar.
 */
export function RasterWeergave({ dagen }: { dagen: Datum[] }) {
  const { agenda, staat, vandaag, nu } = useApp();
  const beeld = dagen.map(datum => {
    const b = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
    return { datum, ...b, heleDag: b.afspraken.filter(a => !a.start), blokken: blokken(b.afspraken) };
  });
  const { van, tot } = rasterUren(beeld.map(b => b.blokken), dagen.includes(vandaag) ? nu : undefined);
  const uren = Array.from({ length: tot - van }, (_, n) => van + n);

  return (
    <div className={'raster' + (dagen.length > 1 ? ' meer' : '')} style={{ '--dagen': dagen.length } as CSSProperties}>
      <div className="raster-boven">
        {beeld.map(b => (
          <section key={b.datum} aria-label={langeDatum(b.datum) + (b.isVandaag ? ', vandaag' : '')}>
            <VakantieRegel datum={b.datum} />
            {(b.heleDag.length > 0 || b.open.length > 0) && (
              <ul className="lijst week-lijst" aria-label="Hele dag en taken">
                {b.heleDag.map(a => <WeekAfspraakRij key={a.id} a={a} voorbij={b.voorbij(a)} />)}
                {b.open.map(t => <WeekTaakRij key={t.id} t={t} />)}
              </ul>
            )}
            <Afgerond key={b.datum} taken={b.klaar} />
            {b.leeg && <p className="stil-tekst raster-leeg">Niets gepland.</p>}
          </section>
        ))}
      </div>
      <div className="raster-uren" style={{ height: uren.length * 60 }}>
        {uren.map(u => <span key={u} className="raster-uur" style={{ top: (u - van) * 60 }} aria-hidden="true">{uurTekst(u)}</span>)}
        <div className="raster-kolommen">
          {beeld.map(b => (
            <ul key={b.datum} className="raster-kolom" aria-label={`Afspraken met een tijd, ${langeDatum(b.datum)}`}>
              {b.blokken.map(x => <RasterBlok key={x.a.id} blok={x} vanaf={van * 60} voorbij={b.voorbij(x.a)} smal={dagen.length * x.kolommen > 1} />)}
              {b.isVandaag && <li className="raster-nu" style={{ top: minuten(nu) - van * 60 }}><span className="sr-only">Nu, {nu}</span></li>}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}

function RasterBlok({ blok: { a, van, tot, kolom, kolommen }, vanaf, voorbij, smal }: { blok: Blok; vanaf: number; voorbij: boolean; smal: boolean }) {
  const { openItem, huishouden, lid } = useApp();
  const bezet = isBezetVanAnder(a, huishouden.ik);
  const namen = a.wie.map(id => lid(id)?.naam).filter(Boolean).join(', ');
  return (
    <li className="raster-plek" style={{ top: van - vanaf, height: tot - van - 1, left: `${(kolom / kolommen) * 100}%`, width: `${100 / kolommen}%` }}>
      <button type="button" className={'raster-blok' + (bezet ? ' dicht' : '') + (voorbij ? ' voorbij' : '')}
        style={{ '--kleur': lidKleur(a.wie, lid) ?? 'var(--inkt-2)' } as CSSProperties}
        onClick={() => openItem(a.id)} aria-label={`${afspraakNaam(a, huishouden.ik)}. Openen`}>
        <span className="raster-titel">{(bezet || a.zichtbaarheid === 'prive') && <IcSlot />}{bezet ? 'Bezet' : a.titel}</span>
        <span className="raster-sub">{smal ? a.start : [a.eind ? `${a.start} – ${a.eind}` : a.start, namen].filter(Boolean).join(' · ')}</span>
      </button>
    </li>
  );
}
