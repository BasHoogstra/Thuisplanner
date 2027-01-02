// De bouwstenen van de vier weergaven uit het Vandaag Designlab (29 december 2026): Tijdlijn, Gezinsfocus, Compact en Mijn
// Vandaag. Alles komt uit dezelfde items als de andere indelingen (gegevens.ts); hier wordt niets bewaard of gekopieerd.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { IcAgenda, IcHerhaal, IcKlok, IcMensen, IcPijl, IcSlot, IcVonk } from '../../components/Iconen';
import { SyncLabel } from '../../components/Lokaal';
import { afspraakNaam, Vinkje } from '../../components/Rijen';
import { useApp } from '../../lib/context';
import { taakMensen } from '../../lib/mensen';
import { isBezetVanAnder, plekVoor, titelVoor } from '../../lib/rechten';
import type { Afspraak, Boodschap, Lid, LidId, Taak } from '../../lib/types';
import { achterstand, isAfspraak, isVoorbij, komendeAfspraken, type KomendeAfspraak } from '../../lib/vandaag';
import { dagKort, type Overzicht } from './gegevens';

/** Alles van vandaag, voor iedereen of voor één gezinslid. Wat voor het hele gezin is, hoort bij iedereen. */
export function useDag(o: Overzicht) {
  const [wie, zetWie] = useState<LidId | null>(null);
  const hoort = (ids: LidId[]) => wie === null || !ids.length || ids.includes(wie);
  const afspraken = o.afsprakenVandaag.filter(a => hoort(a.wie));
  const eerst: KomendeAfspraak | undefined = wie === null ? o.komend.eerst[0]
    : komendeAfspraken(o.app.staat.items.filter(i => isAfspraak(i) && hoort(i.wie)), o.vandaag, o.nu, 1).eerst[0];
  const metTijd = afspraken.filter(a => a.start !== undefined);
  const komt = metTijd.filter(a => !isVoorbij(a, o.nu));
  return {
    wie, zetWie, eerst,
    metTijd, komt,
    heleDag: afspraken.filter(a => a.start === undefined),
    /** Wat er vandaag nog komt na de eerstvolgende. */
    later: komt.filter(a => !(eerst?.datum === o.vandaag && eerst.afspraak.id === a.id)),
    taken: o.taken.filter(t => hoort(taakMensen(t))),
    klaar: o.klaar.filter(t => hoort(taakMensen(t))),
    boodschappen: o.boodschappen,
  };
}
export type Dag = ReturnType<typeof useDag>;
interface Props { o: Overzicht; dag: Dag }

export function DagKop({ o, dag }: Props) {
  const vol = o.afsprakenVandaag.length > 0 || o.taken.length > 0;
  return (
    <>
      <header className="kop dag-hallo">
        <h1>{o.groet}, {o.naam}!</h1>
        <p className="kop-samenvatting">{vol ? 'Dit speelt er vandaag bij jullie thuis.' : 'Vandaag staat er weinig op de planning.'}</p>
      </header>
      {o.app.huishouden.leden.length > 1 && (
        <div className="wie-strook" role="group" aria-label="Voor wie">
          <button type="button" className="wie-chip" aria-pressed={dag.wie === null} onClick={() => dag.zetWie(null)}><span><IcMensen width={16} height={16} />Iedereen</span></button>
          {o.app.huishouden.leden.map(l => (
            <button key={l.id} type="button" className="wie-chip" aria-pressed={dag.wie === l.id} onClick={() => dag.zetWie(dag.wie === l.id ? null : l.id)}><span><Letter lid={l} />{l.naam}</span></button>
          ))}
        </div>
      )}
    </>
  );
}

export const Letter = ({ lid }: { lid: Lid }) => <span className="wie-letter" style={{ '--kleur': lid.kleur } as CSSProperties} aria-hidden="true">{lid.naam.charAt(0)}</span>;

export const DagSectie = ({ titel, rechts, children }: { titel: string; rechts?: string; children: ReactNode }) => (
  <section className="dag-sectie" aria-label={titel}>
    <div className="dag-sectie-kop"><h2>{titel}</h2>{rechts && <small>{rechts}</small>}</div>
    {children}
  </section>
);

function useNamen() {
  const { lid } = useApp();
  return (ids: LidId[]) => ids.flatMap(id => lid(id)?.naam ?? []).join(' & ') || 'Gezin';
}

/** De groene kaart met de eerstvolgende afspraak; is die niet vandaag, dan staat de dag erbij. */
export function EerstKaart({ o, dag, kort, zonderLabel }: Props & { /** Eén regel (Compact). */ kort?: boolean; /** De kaart eromheen heeft die kop al. */ zonderLabel?: boolean }) {
  const namen = useNamen();
  const k = dag.eerst;
  if (!k) {
    return kort ? null : (
      <div className="dag-eerst leeg">
        <span className="dag-eerst-label"><IcVonk width={18} height={18} />Ruimte in je dag</span>
        <span className="dag-eerst-titel">Geen afspraken gepland</span>
        <span className="dag-eerst-sub">Geniet van de rust of pak iets op dat nog openstaat.</span>
      </div>
    );
  }
  const a = k.afspraak, titel = titelVoor(a, o.ik), plek = plekVoor(a, o.ik);
  const tijd = `${k.datum === o.vandaag ? '' : `${dagKort(k.datum, o.vandaag)} `}${a.start}`;
  const open = { type: 'button' as const, onClick: () => o.app.openItem(a.id), 'aria-label': `Eerstvolgende afspraak: ${titel}, ${tijd}. Openen` };
  if (kort) return <button {...open} className="dag-eerst kort"><IcKlok width={22} height={22} /><span><b>{tijd} · {titel}</b><small>Eerstvolgende afspraak</small></span></button>;
  return (
    <button {...open} className="dag-eerst">
      {!zonderLabel && <span className="dag-eerst-label"><IcKlok width={18} height={18} />Eerstvolgende afspraak</span>}
      <span className="dag-eerst-titel">{titel}</span>
      <span className="dag-eerst-sub">{[plek, namen(a.wie)].filter(Boolean).join(' · ')}</span>
      <span className="dag-eerst-voet"><span className="dag-eerst-tijd">{tijd}</span><span>Bekijken</span></span>
    </button>
  );
}

/** Eén regel: een afspraak opent, een taak of boodschap heeft een vinkje. Altijd het echte item, nooit een kopie. */
export function DagRij({ o, item, zonderTijd }: { o: Overzicht; item: Afspraak | Taak | Boodschap; zonderTijd?: boolean }) {
  const namen = useNamen();
  const { app } = o;
  const titel = item.soort === 'boodschap' ? item.naam : item.soort === 'afspraak' ? titelVoor(item, o.ik) : item.titel;
  const klaar = item.soort === 'taak' ? item.klaar : item.soort === 'boodschap' && item.afgevinkt;
  const laat = item.soort === 'taak' && !item.klaar ? achterstand(item, o.vandaag) : '';
  const slot = item.soort === 'afspraak' && (isBezetVanAnder(item, o.ik) || item.zichtbaarheid === 'prive');
  const sub = item.soort === 'afspraak' ? [!zonderTijd && (item.start ?? 'Hele dag'), namen(item.wie), 'Agenda']
    : item.soort === 'taak' ? [item.bezig && !item.klaar && 'Bezig', namen(taakMensen(item)), 'Taken'] : ['Gezin', 'Boodschappen'];
  return (
    <li className={'dag-rij' + (klaar ? ' klaar' : '') + (item.soort === 'afspraak' && zonderTijd && isVoorbij(item, o.nu) ? ' voorbij' : '')}>
      {item.soort === 'afspraak' ? <span className="dag-icoon" aria-hidden="true"><IcAgenda width={18} height={18} /></span> : (
        <button type="button" className="vink-knop" role="checkbox" aria-checked={klaar ? true : item.soort === 'taak' && item.bezig ? 'mixed' : false} disabled={!!item.sync}
          aria-label={titel} onClick={() => app.wissel(item.id, klaar ? `${titel} weer open` : `${titel} afgerond`)}>
          <Vinkje aan={klaar} half={item.soort === 'taak' && !!item.bezig} />
        </button>
      )}
      <button type="button" className="dag-open" onClick={() => app.openItem(item.id)} aria-label={item.soort === 'afspraak' ? `${afspraakNaam(item, o.ik)}. Openen` : `${titel} openen`}>
        <span className="dag-tekst">
          <b>{slot && <IcSlot className="rij-slot" />}{titel}{item.soort === 'afspraak' && item.herhaling && !isBezetVanAnder(item, o.ik) && <IcHerhaal className="rij-herhaal" />}</b>
          <small>{laat && <span className="te-laat">te laat, {laat} · </span>}{sub.filter(Boolean).join(' · ')}<SyncLabel sync={item.sync} /></small>
        </span>
        <IcPijl className="dag-pijl" />
      </button>
    </li>
  );
}

/** Regels onder elkaar, met een grens: een drukke dag blijft te overzien, de rest is één tik weg. */
export function DagLijst({ o, items, max = 6, leeg, meer, los }: {
  o: Overzicht; items: (Afspraak | Taak | Boodschap)[]; max?: number; leeg?: string;
  /** Losse kaartjes in plaats van één blok met lijnen. */ los?: boolean;
  /** Waar de rest staat. */ meer: { naam: string; naar: () => void };
}) {
  if (!items.length) return leeg ? <p className="dag-leegte">{leeg}</p> : null;
  return (
    <>
      <ul className={'dag-lijst' + (los ? ' los' : '')}>{items.slice(0, max).map(i => <DagRij key={i.id} o={o} item={i} />)}</ul>
      {items.length > max && <button type="button" className="dag-link" onClick={meer.naar}>Nog {items.length - max} · {meer.naam}</button>}
    </>
  );
}
export const naar = (o: Overzicht) => ({
  agenda: { naam: 'hele dag', naar: () => o.naarAgenda({ weergave: 'dag', datum: o.vandaag }) },
  taken: { naam: 'alle taken', naar: () => o.naarAgenda({ weergave: 'taken' }) },
  boodschappen: { naam: 'hele lijst', naar: () => o.app.gaNaar('boodschappen') },
});

/** Per gezinslid hoeveel er vandaag nog is en wat er als eerste komt; een tik toont alleen die persoon. Een verborgen onderdeel
 *  telt niet mee en komt niet in beeld (besluit 19). */
export function GezinTegels({ o, dag }: Props) {
  return (
    <div className="gezin-tegels">
      {o.app.huishouden.leden.map(l => {
        const afspraken = o.toon.afspraken ? o.afsprakenVandaag.filter(a => a.wie.includes(l.id) && !isVoorbij(a, o.nu)) : [];
        const taken = o.toon.taken ? o.taken.filter(t => taakMensen(t).includes(l.id)) : [];
        const n = afspraken.length + taken.length;
        const eerst = afspraken[0] ? titelVoor(afspraken[0], o.ik) : taken[0]?.titel ?? 'Even rust';
        return (
          <button key={l.id} type="button" className="gezin-tegel" aria-pressed={dag.wie === l.id} onClick={() => dag.zetWie(dag.wie === l.id ? null : l.id)}
            aria-label={`${l.naam}: ${n ? `${n} vandaag, eerst ${eerst}` : 'niets meer vandaag'}`}>
            <Letter lid={l} /><span className="dag-tekst"><b>{l.naam} · {n}</b><small>{eerst}</small></span>
          </button>
        );
      })}
    </div>
  );
}

export function DagKlaar({ o, dag }: Props) {
  const [open, zetOpen] = useState(false);
  const n = dag.klaar.length;
  if (!n || !o.toon.taken) return null;
  return (
    <div className="dag-klaar">
      <button type="button" aria-expanded={open} onClick={() => zetOpen(!open)}><Vinkje aan /><span>{n} afgerond</span><IcPijl className={'dag-pijl' + (open ? ' open' : '')} /></button>
      {open && <ul className="dag-lijst los" aria-label="Afgerond vandaag">{dag.klaar.map(t => <DagRij key={t.id} o={o} item={t} />)}</ul>}
    </div>
  );
}
