import { AfspraakRij } from '../../components/Rijen';
import { vanDatum } from '../../lib/datum';
import { isVoorbij } from '../../lib/vandaag';
import {
  Afgerond, AfsprakenKop, Afspraken, BijzondereDag, Doorkijk, metGroep, Taken, TakenKop, TakenRest, Uitnodigingen, Verder, type IndelingProps,
} from './delen';

/** Dagritme (hoort bij Helder): de hele dag op volgorde van tijd, met een streep bij nu, en daaronder de checklist. */
export function Dagritme({ o }: IndelingProps) {
  const { toon, nu } = o;
  const dag = o.afsprakenVandaag.filter(a => !o.bijzonder.some(b => b.id === a.id));
  const geweest = dag.filter(a => isVoorbij(a, nu)), komt = dag.filter(a => !isVoorbij(a, nu));
  const heleDag = komt.filter(a => a.start === undefined), metTijd = komt.filter(a => a.start !== undefined);
  // Is de dag leeg of voorbij, dan staat er wat er hierna komt.
  const hierna = metTijd.length ? [] : o.komend.eerst.slice(0, 1);
  return (
    <>
      <header className="kop dag-kop">
        <div>
          <h1>Dagplanning</h1>
          <p className="kop-samenvatting">{o.groet}, {o.naam}. {o.samenvatting}</p>
        </div>
        <span className="dag-nummer" aria-hidden="true">{vanDatum(o.vandaag).getDate()}</span>
      </header>
      <BijzondereDag o={o} />
      <Uitnodigingen />
      {toon.afspraken && (
        <section aria-labelledby="h-afspraken">
          <AfsprakenKop o={o} titel="Agenda" />
          {dag.length > 0 && (
            <ul className="lijst compact dag-lijn">
              {heleDag.map(a => <AfspraakRij key={a.id} a={a} compact />)}
              {geweest.map(a => <AfspraakRij key={a.id} a={a} compact voorbij />)}
              {(geweest.length > 0 || metTijd.length > 0) && <li className="nu-lijn"><span>Nu {nu}</span></li>}
              {metTijd.map(a => <AfspraakRij key={a.id} a={a} compact metPlek />)}
            </ul>
          )}
          {!metTijd.length && <p className="stil-tekst dag-leeg">{hierna.length ? 'Verder niets vandaag. Hierna:' : 'Verder niets vandaag.'}</p>}
          <Afspraken o={o} lijst={hierna} />
        </section>
      )}
      {toon.taken && (o.taken.length > 0 || o.klaar.length > 0 || Object.values(o.restNaVandaag).some(Boolean)) && (
        <section aria-labelledby="h-taken">
          <TakenKop o={o} titel="Checklist" />
          {!o.taken.length && <p className="stil-tekst">{o.klaar.length ? 'Alles van vandaag is gedaan.' : 'Geen taken voor vandaag.'}</p>}
          <Taken o={o} lijst={metGroep(o.taken, o.vandaag)} />
          <TakenRest o={o} rest={o.restNaVandaag} />
          <Afgerond o={o} />
        </section>
      )}
      <Doorkijk o={o} />
      <Verder o={o} />
    </>
  );
}
