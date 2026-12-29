import { useState } from 'react';
import { IcKlok, IcVonk } from '../../components/Iconen';
import { DagKlaar, DagKop, DagLijst, DagSectie, EerstKaart, GezinTegels, naar, useDag } from './dag';
import { BijzondereDag, TakenRest, Uitnodigingen, Verder, type IndelingProps } from './delen';

/** Gezinsfocus (Vandaag Designlab, B): eerst wat aandacht vraagt, dan het hele gezin, en de rest van de dag ingeklapt. */
export function Gezinsfocus({ o }: IndelingProps) {
  const dag = useDag(o), { toon } = o, ga = naar(o);
  const [open, zetOpen] = useState(false);
  const afspraken = toon.afspraken ? [...dag.heleDag, ...dag.later] : [], boodschappen = toon.boodschappen ? dag.boodschappen : [];
  const n = afspraken.length + boodschappen.length;
  return (
    <>
      <DagKop o={o} dag={dag} />
      <Uitnodigingen />
      {toon.afspraken && <EerstKaart o={o} dag={dag} />}
      <BijzondereDag o={o} />
      {toon.taken && !o.niets && (
        <section className="dag-blok" aria-label="Vraagt nu aandacht">
          <div className="dag-blok-kop"><span className="dag-blok-icoon warm" aria-hidden="true"><IcVonk width={20} height={20} /></span>
            <span className="dag-tekst"><h2>Vraagt nu aandacht</h2><small>{dag.taken.length} {dag.taken.length === 1 ? 'actie' : 'acties'}</small></span></div>
          <DagLijst o={o} items={dag.taken} meer={ga.taken} leeg="Alles onder controle." />
        </section>
      )}
      {(toon.afspraken || toon.taken) && !o.niets && <DagSectie titel="Jullie gezin"><GezinTegels o={o} dag={dag} /></DagSectie>}
      {n > 0 && (
        <section className="dag-blok" aria-label="Later op de dag">
          <div className="dag-blok-kop"><span className="dag-blok-icoon" aria-hidden="true"><IcKlok width={20} height={20} /></span>
            <span className="dag-tekst"><h2>Later op de dag</h2><small>{n} {n === 1 ? 'item' : 'items'}</small></span>
            <button type="button" className="dag-link" aria-expanded={open} onClick={() => zetOpen(!open)}>{open ? 'Inklappen' : 'Uitklappen'}</button></div>
          {open && <><DagLijst o={o} items={afspraken} meer={ga.agenda} /><DagLijst o={o} items={boodschappen} max={4} meer={ga.boodschappen} /></>}
        </section>
      )}
      <DagKlaar o={o} dag={dag} />
      {toon.taken && <TakenRest o={o} rest={o.restNaVandaag} />}
      <Verder o={o} />
    </>
  );
}
