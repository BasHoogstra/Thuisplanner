import { useState } from 'react';
import { WeekAfspraakRij } from '../../components/Rijen';
import { laterInMaand, MAANDEN } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { langeDatum, vanDatum, weekdagKort } from '../../lib/datum';

/** Zoveel dagen staan er meteen; de rest komt met één tik. Een drukke maand blijft zo te overzien. */
const EERST = 7;

/** Onder de maandkalender: de afspraken na de gekozen dag, per dag met een datumblok. Een tik op het blok kiest die dag. */
export function LaterDezeMaand() {
  const { agenda, zetAgenda, staat } = useApp();
  // De keuze "alles" hoort bij deze maand: een andere maand begint weer kort.
  const [alles, zetAlles] = useState('');
  const maandId = agenda.datum.slice(0, 7);
  const dagen = laterInMaand(staat.items, agenda.datum, agenda.filter);
  const maand = MAANDEN[vanDatum(agenda.datum).getMonth()].toLowerCase();
  const getoond = alles === maandId ? dagen : dagen.slice(0, EERST);
  return (
    <section className="later-maand" aria-labelledby="h-later">
      <h2 id="h-later" className="sectie-kop">Later in {maand}</h2>
      {!dagen.length && <p className="later-leeg">Verder geen afspraken in {maand}.</p>}
      {getoond.length > 0 && (
        <ul className="lijst later-lijst">
          {getoond.map(({ datum, afspraken }) => (
            <li key={datum} className="later-dag">
              <button type="button" className="datumblok" aria-label={`Kies ${langeDatum(datum)}`}
                onClick={() => { zetAgenda({ datum }); window.scrollTo({ top: 0 }); }}>
                <span>{weekdagKort(datum)}</span><b>{vanDatum(datum).getDate()}</b>
              </button>
              <ul className="week-lijst" aria-label={langeDatum(datum)}>
                {afspraken.map(a => <WeekAfspraakRij key={a.id} a={a} />)}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {getoond.length < dagen.length && (
        <button type="button" className="knop stil later-meer" onClick={() => zetAlles(maandId)}>Toon hele maand</button>
      )}
    </section>
  );
}
