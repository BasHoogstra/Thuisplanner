import { useState, type ReactNode } from 'react';
import { IcPijl } from '../../components/Iconen';
import { SyncLabel } from '../../components/Lokaal';
import { Vinkje, Wie } from '../../components/Rijen';
import { taakMensen } from '../../lib/mensen';
import { isVoorbij } from '../../lib/vandaag';
import { taakLabel } from './gegevens';
import {
  Afgerond, Afspraken, BijzondereDag, Doorkijk, Eerstvolgende, HeleDagRegel, heleDagZonderBijzonder, Taken, TakenRest, Uitnodigingen, Verder, Voortgang,
  type IndelingProps,
} from './delen';

/** Volgende actie (hoort bij Focus): één afspraak en één taak groot; de rest staat ingeklapt. */
export function Volgende({ o }: IndelingProps) {
  const { app, toon, komend, vandaag } = o;
  const [eerste, ...anders] = komend.eerst;
  // Is de eerste vandaag, dan staat achter de knop alles wat vandaag nog komt; anders de volgende twee.
  const overig = o.nadruk
    ? o.afsprakenVandaag.filter(a => a.start !== undefined && a.id !== o.nadruk!.id && !isVoorbij(a, o.nu)).map(afspraak => ({ afspraak, datum: vandaag }))
    : anders;
  const [taak, ...taken] = o.overzicht.zichtbaar;
  const label = taak && taakLabel(taak.taak, taak.groep, vandaag);
  return (
    <>
      <header className="kop">
        <h1>Jouw focus</h1>
        <p className="kop-samenvatting">{o.groet}, {o.naam}. {o.samenvatting}</p>
      </header>
      <BijzondereDag o={o} />
      <Uitnodigingen />
      {toon.afspraken && (
        <section aria-label="Afspraken">
          {eerste
            ? <Eerstvolgende o={o} k={eerste} soort="eerst-groot" kop="Eerstvolgende afspraak" />
            : <p className="focus-leeg">Geen afspraken met een tijd de komende week.</p>}
          <HeleDagRegel o={o} afspraken={heleDagZonderBijzonder(o)} />
          {overig.length > 0 && (
            <Uitklap titel={o.nadruk ? `Nog ${overig.length} vandaag` : `Daarna ${overig.length === 1 ? '1 afspraak' : `${overig.length} afspraken`}`}>
              <Afspraken o={o} lijst={overig} metDag={!o.nadruk} />
            </Uitklap>
          )}
          <button type="button" className="link blok-link focus-link" onClick={() => o.naarAgenda({ weergave: o.agendaWeergave, datum: vandaag })}>
            Hele agenda <IcPijl />
          </button>
        </section>
      )}
      {toon.taken && (taak || o.klaar.length > 0) && (
        <section className="focus-taak" aria-labelledby="h-taken">
          <h2 id="h-taken" className="focus-label">Volgende taak</h2>
          {taak ? (
            <div className="focus-taak-rij">
              <button type="button" className="vink-knop" role="checkbox" aria-checked={taak.taak.bezig ? 'mixed' : false} disabled={!!taak.taak.sync}
                aria-label={taak.taak.titel} onClick={() => app.wissel(taak.taak.id, `${taak.taak.titel} afgerond`)}>
                <Vinkje aan={false} half={taak.taak.bezig} />
              </button>
              <button type="button" className="focus-taak-open" onClick={() => app.openItem(taak.taak.id)} aria-label={`${taak.taak.titel} openen`}>
                <span className="focus-taak-titel">{taak.taak.titel}</span>
                <span className="rij-sub">
                  {taakMensen(taak.taak).length > 0 && <Wie ids={taakMensen(taak.taak)} klein />}
                  {label && <span className={'plek' + (taak.groep === 'te-laat' ? ' te-laat' : '')}>{taak.groep === 'te-laat' ? `te laat · ${label}` : label}</span>}
                  <SyncLabel sync={taak.taak.sync} />
                </span>
              </button>
            </div>
          ) : <p className="focus-leeg">Alles is gedaan.</p>}
          <Voortgang o={o} />
          {taken.length > 0 && (
            <Uitklap titel={taken.length === 1 ? 'Daarna 1 taak' : `Daarna ${taken.length} taken`}>
              <Taken o={o} lijst={taken} /><TakenRest o={o} rest={o.overzicht.rest} />
            </Uitklap>
          )}
          <Afgerond o={o} />
          <button type="button" className="link blok-link focus-link" onClick={() => o.naarAgenda({ weergave: 'taken' })}>Alle taken <IcPijl /></button>
        </section>
      )}
      <Doorkijk o={o} />
      <Verder o={o} />
    </>
  );
}

function Uitklap({ titel, children }: { titel: string; children: ReactNode }) {
  const [open, zetOpen] = useState(false);
  return (
    <>
      <button type="button" className="focus-uitklap" aria-expanded={open} onClick={() => zetOpen(!open)}>
        {titel}<IcPijl className={'uitklap-pijl' + (open ? ' open' : '')} />
      </button>
      {open && children}
    </>
  );
}
