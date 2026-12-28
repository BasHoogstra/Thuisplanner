import { plusDagen } from '../../lib/datum';
import { titelVoor } from '../../lib/rechten';
import type { Afspraak } from '../../lib/types';
import {
  Afgerond, AfsprakenKop, Afspraken, BijzondereDag, HeleDagRegel, heleDagZonderBijzonder, Taken, TakenKop, TakenRest, Uitnodigingen, Verder, type IndelingProps,
} from './delen';

/** Tegels (hoort bij Blokken): elk onderdeel een eigen gekleurd blok met een getal, en daaronder waar het om gaat. */
export function Tegels({ o }: IndelingProps) {
  const { app, toon, komend, overzicht } = o;
  const vandaag = o.komend.eerst.filter(k => k.datum === o.vandaag);
  const nogVandaag = vandaag.length + komend.nogVandaag + komend.heleDag.length;
  const eerst = (a: Afspraak | undefined) => a && `${a.start ? `${a.start} ` : ''}${titelVoor(a, o.ik)}`;
  const tegels = [
    toon.afspraken && { kleur: 'a', naam: 'Agenda', n: nogVandaag, een: 'afspraak', meer: 'afspraken', tekst: eerst(o.nadruk ?? komend.heleDag[0]), leeg: 'Vandaag vrij',
      naar: () => o.naarAgenda({ weergave: 'dag', datum: o.vandaag }) },
    toon.taken && { kleur: 'b', naam: 'Taken', n: o.taken.length, een: 'voor vandaag', meer: 'voor vandaag', tekst: o.taken[0]?.titel, leeg: 'Niets voor vandaag',
      naar: () => o.naarAgenda({ weergave: 'taken' }) },
    toon.boodschappen && { kleur: 'c', naam: 'Boodschappen', n: o.boodschappen.length, een: 'te halen', meer: 'te halen', tekst: o.boodschappen[0]?.naam, leeg: 'Niets te halen',
      naar: () => app.gaNaar('boodschappen') },
    toon.afspraken && { kleur: 'd', naam: 'Morgen', n: o.morgen.length, een: 'afspraak', meer: 'afspraken', tekst: eerst(o.morgen[0]), leeg: 'Nog niets',
      naar: () => o.naarAgenda({ weergave: 'dag', datum: plusDagen(o.vandaag, 1) }) },
  ].filter(t => !!t);
  return (
    <>
      <header className="kop">
        <h1>Ons overzicht<span className="kop-punt">.</span></h1>
        <p className="kop-samenvatting">{o.groet}, {o.naam}. {o.samenvatting}</p>
      </header>
      <BijzondereDag o={o} />
      <Uitnodigingen />
      <div className="tegels">
        {tegels.map(t => (
          <button key={t.naam} type="button" className={`tegel tegel-${t.kleur}`} onClick={t.naar}
            aria-label={`${t.naam}: ${t.n} ${t.n === 1 ? t.een : t.meer}. ${t.n ? `Eerst ${t.tekst}` : t.leeg}`}>
            <span className="tegel-naam">{t.naam}</span>
            <span className="tegel-getal"><strong>{t.n}</strong> {t.n === 1 ? t.een : t.meer}</span>
            <span className="tegel-tekst">{t.n ? t.tekst : t.leeg}</span>
          </button>
        ))}
      </div>
      <div className="tegel-blokken">
        {toon.afspraken && (vandaag.length > 0 || heleDagZonderBijzonder(o).length > 0) && (
          <section className="tegel-blok" aria-labelledby="h-afspraken">
            <AfsprakenKop o={o} titel="Afspraken vandaag" />
            <Afspraken o={o} lijst={vandaag} metDag={false} />
            <HeleDagRegel o={o} afspraken={heleDagZonderBijzonder(o)} />
            {komend.nogVandaag > 0 && (
              <button type="button" className="link uitklap-regel" onClick={() => o.naarAgenda({ weergave: 'dag', datum: o.vandaag })}>
                <span>Nog {komend.nogVandaag} vandaag · <span className="regel-link">hele dag</span></span>
              </button>
            )}
          </section>
        )}
        {toon.taken && (overzicht.zichtbaar.length > 0 || o.klaar.length > 0) && (
          <section className="tegel-blok" aria-labelledby="h-taken">
            <TakenKop o={o} titel="Te doen" />
            <Taken o={o} lijst={overzicht.zichtbaar} />
            <TakenRest o={o} rest={overzicht.rest} />
            <Afgerond o={o} />
          </section>
        )}
      </div>
      <Verder o={o} />
    </>
  );
}
