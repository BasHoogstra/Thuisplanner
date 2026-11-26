// Kleine keuzes die pas verschijnen als je één onderdeel wilt wijzigen: de dag, de tijd, wie. Gedeeld door de centrale +
// (SnelInvoer) en het detailvenster (DetailVenster), zodat ze overal hetzelfde werken en eruitzien.
import { dagLabel, isGeldigeDatum, plusDagen } from '../lib/datum';
import { MOMENT_KNOP, MOMENTEN } from '../lib/vakantie';
import type { Datum, Lid, LidId, TaakMoment } from '../lib/types';

export const SNELLE_TIJDEN = ['09:00', '12:00', '15:30', '18:00'];

/** Vandaag, morgen, overmorgen, een andere datum, en (bij een taak) "Geen datum". */
export function DatumKeuze({ vandaag, datum, geenDatum, kies, kop = 'Wanneer' }: {
  vandaag: Datum; datum: Datum | null; geenDatum: boolean; kies: (d: Datum | null) => void; kop?: string;
}) {
  const snel = [0, 1, 2].map(n => plusDagen(vandaag, n));
  return (
    <>
      <div className="keuzes" role="group" aria-label={kop}>
        {snel.map(d => (
          <button key={d} type="button" className={'keuze' + (datum === d ? ' aan' : '')} aria-pressed={datum === d} onClick={() => kies(d)}>{dagLabel(d, vandaag)}</button>
        ))}
        {geenDatum && (
          <button type="button" className={'keuze' + (!datum ? ' aan' : '')} aria-pressed={!datum} onClick={() => kies(null)}>Geen datum</button>
        )}
      </div>
      <label className="veld-sub"><span className="sr-only">Andere datum</span>
        <input type="date" aria-label="Andere datum" value={datum ?? ''} onChange={e => { if (isGeldigeDatum(e.target.value)) kies(e.target.value); }} />
      </label>
    </>
  );
}

/** Hele dag, een snelle tijd of een eigen tijd; met eind (optioneel). */
export function TijdKeuze({ start, eind, kies, metEind = false }: {
  /** viaVeld: getypt in een tijdveld (het paneel blijft dan open). */
  start: string; eind?: string; kies: (start: string, eind?: string, viaVeld?: boolean) => void; metEind?: boolean;
}) {
  return (
    <>
      <div className="keuzes" role="group" aria-label="Hoe laat">
        <button type="button" className={'keuze' + (!start ? ' aan' : '')} aria-pressed={!start} onClick={() => kies('')}>Hele dag</button>
        {SNELLE_TIJDEN.map(t => (
          <button key={t} type="button" className={'keuze' + (start === t ? ' aan' : '')} aria-pressed={start === t} onClick={() => kies(t, eind)}>{t}</button>
        ))}
      </div>
      <div className="tijden">
        <label><span className="tijd-label">Van</span>
          <input type="time" aria-label="Andere tijd" value={start} onChange={e => kies(e.target.value, eind, true)} />
        </label>
        {metEind && start && (
          <label><span className="tijd-label">Tot</span>
            <input type="time" aria-label="Eindtijd" value={eind ?? ''} onChange={e => kies(start, e.target.value || undefined, true)} />
          </label>
        )}
      </div>
    </>
  );
}

/**
 * Wie: bij een afspraak meer (of iedereen); bij een taak meer (of niemand). enkel: één persoon, want de server in lokaal en staging kent
 * er bij een taak maar één (besluit 18, gate "Meerdere verantwoordelijken").
 */
export function WieKeuze({ leden, wie, enkel, taak, kies }: { leden: Lid[]; wie: LidId[]; enkel: boolean; taak?: boolean; kies: (wie: LidId[]) => void }) {
  return (
    <div className="keuzes" role="group" aria-label={enkel || taak ? 'Wie pakt het op' : 'Voor wie'}>
      {!enkel && (
        <button type="button" className={'keuze' + (!wie.length ? ' aan' : '')} aria-pressed={!wie.length} onClick={() => kies([])}>{taak ? 'Niemand' : 'Iedereen'}</button>
      )}
      {leden.map(l => {
        const aan = wie.includes(l.id);
        const nieuw = enkel ? (aan ? [] : [l.id]) : aan ? wie.filter(x => x !== l.id) : [...wie, l.id];
        return (
          <button key={l.id} type="button" className={'keuze' + (aan ? ' aan' : '')} aria-pressed={aan} onClick={() => kies(nieuw)}>
            <span className="stip" style={{ background: l.kleur }} aria-hidden="true" />{l.naam}
          </button>
        );
      })}
    </div>
  );
}

/**
 * P7c (docs/thuisplanner-vakantietaken-zichtbaarheid.md §3.1): vanaf wanneer een voorbereiding zonder datum in de Agenda en
 * op het Overzicht staat. Gedeeld door het blok Voorbereidingen (de standaard van de vakantie) en het taakvenster (de
 * afwijking per taak; dan met "Zoals de vakantie" ervoor, null). De knoppen lopen door naar een volgende regel en zijn
 * minstens 44 px hoog, zodat alle keuzes op 320 px passen.
 */
export function MomentKeuze({ gekozen, kies, zoalsVakantie, label }: {
  gekozen: TaakMoment | null; kies: (m: TaakMoment | null) => void; zoalsVakantie?: boolean; label: string;
}) {
  return (
    <div className="keuzes moment-keuzes" role="group" aria-label={label}>
      {zoalsVakantie && (
        <button type="button" className={'keuze' + (gekozen === null ? ' aan' : '')} aria-pressed={gekozen === null} onClick={() => kies(null)}>Zoals de vakantie</button>
      )}
      {MOMENTEN.map(m => (
        <button key={m} type="button" className={'keuze' + (gekozen === m ? ' aan' : '')} aria-pressed={gekozen === m} onClick={() => kies(m)}>{MOMENT_KNOP[m]}</button>
      ))}
    </div>
  );
}
