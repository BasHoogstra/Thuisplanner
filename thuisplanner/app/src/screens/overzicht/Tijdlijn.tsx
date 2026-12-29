import { DagKlaar, DagKop, DagLijst, DagRij, DagSectie, EerstKaart, naar, useDag } from './dag';
import { BijzondereDag, TakenRest, Uitnodigingen, Verder, type IndelingProps } from './delen';

/** Tijdlijn (Vandaag Designlab, A): de dag van vroeg naar laat, en daaronder wat niet aan een tijd vastzit. */
export function Tijdlijn({ o }: IndelingProps) {
  const dag = useDag(o), { toon } = o, ga = naar(o);
  const flexibel = [...(toon.afspraken ? dag.heleDag : []), ...(toon.taken ? dag.taken : [])];
  return (
    <>
      <DagKop o={o} dag={dag} />
      <Uitnodigingen />
      {toon.afspraken && <EerstKaart o={o} dag={dag} />}
      <BijzondereDag o={o} />
      {toon.afspraken && !o.niets && (
        <DagSectie titel="Dagplanning" rechts={`${dag.metTijd.length} gepland`}>
          {dag.metTijd.length ? (
            <ol className="tijdlijn">
              {dag.metTijd.map(a => (
                <li key={a.id}><span className="tijdlijn-tijd" aria-hidden="true">{a.start}</span><span className="tijdlijn-punt" aria-hidden="true" /><ul><DagRij o={o} item={a} zonderTijd /></ul></li>
              ))}
            </ol>
          ) : <p className="dag-leegte">Geen geplande afspraken.</p>}
        </DagSectie>
      )}
      {(flexibel.length > 0 || (toon.boodschappen && dag.boodschappen.length > 0)) && (
        <DagSectie titel="Flexibel vandaag">
          <DagLijst o={o} items={flexibel} meer={ga.taken} los />
          {toon.boodschappen && <DagLijst o={o} items={dag.boodschappen} max={3} meer={ga.boodschappen} los />}
        </DagSectie>
      )}
      <DagKlaar o={o} dag={dag} />
      {toon.taken && <TakenRest o={o} rest={o.restNaVandaag} />}
      <Verder o={o} />
    </>
  );
}
