import { DagKlaar, DagKop, DagLijst, DagSectie, EerstKaart, naar, useDag } from './dag';
import { BijzondereDag, TakenRest, Uitnodigingen, Verder, type IndelingProps } from './delen';

/** Compact (Vandaag Designlab, C): meer in beeld, met korte regels per onderdeel. */
export function Compact({ o }: IndelingProps) {
  const dag = useDag(o), { toon } = o, ga = naar(o);
  const agenda = [...dag.heleDag, ...dag.komt];
  return (
    <>
      <DagKop o={o} dag={dag} />
      <Uitnodigingen />
      {toon.afspraken && <EerstKaart o={o} dag={dag} kort />}
      <BijzondereDag o={o} />
      {!o.niets && (
        <>
          {toon.afspraken && <DagSectie titel="Agenda" rechts={`${agenda.length} open`}><DagLijst o={o} items={agenda} meer={ga.agenda} leeg="Niets gepland." /></DagSectie>}
          {toon.taken && <DagSectie titel="Taken" rechts={`${dag.taken.length} open`}><DagLijst o={o} items={dag.taken} meer={ga.taken} leeg="Niets gepland." /></DagSectie>}
          {toon.boodschappen && <DagSectie titel="Boodschappen" rechts={`${dag.boodschappen.length} open`}><DagLijst o={o} items={dag.boodschappen} max={5} meer={ga.boodschappen} leeg="Niets te halen." /></DagSectie>}
        </>
      )}
      <DagKlaar o={o} dag={dag} />
      {toon.taken && <TakenRest o={o} rest={o.restNaVandaag} />}
      <Verder o={o} />
    </>
  );
}
