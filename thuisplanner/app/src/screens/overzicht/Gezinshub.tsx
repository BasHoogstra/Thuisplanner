import type { CSSProperties } from 'react';
import { SyncLabel } from '../../components/Lokaal';
import { afspraakNaam, Vinkje } from '../../components/Rijen';
import { vandaagPerLid, type LidVandaag } from '../../lib/overzicht';
import { titelVoor } from '../../lib/rechten';
import {
  Afgerond, AfsprakenKop, BijzondereDag, Doorkijk, Eerstvolgende, TakenRest, Uitnodigingen, Verder, Voortgang, type IndelingProps,
} from './delen';

const PER_KAART = 3;

/** Gezinshub (hoort bij Samen): een warme begroeting, wat er straks is, en vandaag per gezinslid. */
export function Gezinshub({ o }: IndelingProps) {
  const { app, toon, komend } = o;
  const alle = vandaagPerLid(app.staat.items, o.vandaag, o.nu, app.huishouden.leden, new Set(o.bijzonder.map(a => a.id)))
    .map(l => ({ ...l, afspraken: toon.afspraken ? l.afspraken : [], taken: toon.taken ? l.taken : [] }));
  const vol = alle.filter(l => l.afspraken.length || l.taken.length);
  const vrij = alle.flatMap(l => (l.lid && !vol.includes(l) ? [l.lid.naam] : []));
  // Alleen zeggen wat klopt: niet "niets gepland" als er al iets geweest of gedaan is, of als een onderdeel verborgen is.
  const wat = toon.afspraken && toon.taken ? 'niets' : toon.afspraken ? 'geen afspraken' : 'geen taken';
  const leeg = wat === 'niets' && !o.afsprakenVandaag.length && !o.klaar.length;
  return (
    <>
      <header className="kop">
        <h1>Hoi {o.naam}<span className="kop-punt">.</span></h1>
        <p className="kop-samenvatting">Samen houden we overzicht.</p>
      </header>
      <BijzondereDag o={o} />
      <Uitnodigingen />
      {toon.afspraken && komend.eerst[0] && <Eerstvolgende o={o} k={komend.eerst[0]} soort="eerst-kaart" />}
      {(toon.afspraken || toon.taken) && (
        <section aria-labelledby="h-afspraken">
          <AfsprakenKop o={o} titel="Ons gezin vandaag" />
          {vol.length > 0 && <div className="gezin">{vol.map(l => <LidKaart key={l.lid?.id ?? 'samen'} l={l} o={o} />)}</div>}
          {vol.length === 0
            ? <p className="gezin-vrij">{leeg ? 'Vandaag staat er niets gepland.' : `Verder ${wat} vandaag.`}</p>
            : vrij.length > 0 && <p className="gezin-vrij">Verder {wat} vandaag voor {opsomming(vrij)}</p>}
        </section>
      )}
      {toon.taken && <div className="taken-onder"><Voortgang o={o} /><TakenRest o={o} rest={o.restNaVandaag} altijd /><Afgerond o={o} /></div>}
      <Doorkijk o={o} />
      <Verder o={o} />
    </>
  );
}

const opsomming = (n: string[]) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} en ${n[n.length - 1]}`);

function LidKaart({ l: { lid, afspraken, taken }, o }: { l: LidVandaag } & IndelingProps) {
  const { app } = o;
  const naam = lid?.naam ?? 'Samen';
  const meerAfspraken = afspraken.length - PER_KAART, meerTaken = taken.length - PER_KAART;
  return (
    <section className="lid-kaart" aria-label={naam} style={{ '--kleur': lid?.kleur ?? 'var(--accent)' } as CSSProperties}>
      <h3><span className="lid-letter" aria-hidden="true">{lid ? naam.charAt(0) : '♡'}</span>{naam}</h3>
      <ul>
        {afspraken.slice(0, PER_KAART).map(a => (
          <li key={a.id}>
            <button type="button" className="lid-afspraak" onClick={() => app.openItem(a.id)} aria-label={`${afspraakNaam(a, o.ik)}. Openen`}>
              <span className="lid-tijd">{a.start ?? 'Hele dag'}</span>{titelVoor(a, o.ik)}<SyncLabel sync={a.sync} />
            </button>
          </li>
        ))}
        {taken.slice(0, PER_KAART).map(t => (
          <li key={t.id} className="lid-taak">
            <button type="button" className="vink-knop" role="checkbox" aria-checked={t.bezig ? 'mixed' : false} disabled={!!t.sync}
              aria-label={t.titel} onClick={() => app.wissel(t.id, `${t.titel} afgerond`)}>
              <Vinkje aan={false} half={t.bezig} />
            </button>
            <button type="button" className="lid-open" onClick={() => app.openItem(t.id)} aria-label={`${t.titel} openen`}>
              {t.titel}{t.datum! < o.vandaag && <span className="plek te-laat">te laat</span>}<SyncLabel sync={t.sync} />
            </button>
          </li>
        ))}
      </ul>
      {/* Twee knoppen: een taak die te laat is, staat niet op de dag van vandaag in de Agenda, wel in de takenlijst. */}
      {meerAfspraken > 0 && (
        <button type="button" className="link lid-meer" onClick={() => o.naarAgenda({ weergave: 'dag', datum: o.vandaag })}>
          Nog {meerAfspraken} {meerAfspraken === 1 ? 'afspraak' : 'afspraken'}
        </button>
      )}
      {meerTaken > 0 && (
        <button type="button" className="link lid-meer" onClick={() => o.naarAgenda({ weergave: 'taken' })}>
          Nog {meerTaken} {meerTaken === 1 ? 'taak' : 'taken'}
        </button>
      )}
    </section>
  );
}
