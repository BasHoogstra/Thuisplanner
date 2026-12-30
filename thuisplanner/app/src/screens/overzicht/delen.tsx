// Onderdelen die meer indelingen van het Overzicht gebruiken.
import { useState, type ReactNode } from 'react';
import { IcAgenda, IcBoodschappen, IcKoffer, IcPijl, IcSter, IcVink } from '../../components/Iconen';
import { UitnodigingMelding } from '../../components/Onboarding';
import { AfspraakRij, TaakRij, Wie, tijdTekst } from '../../components/Rijen';
import { useApp } from '../../lib/context';
import { langeDatumHoofdletter, plusDagen, verschilInDagen } from '../../lib/datum';
import { overTijd } from '../../lib/overzicht';
import { plekVoor, titelVoor } from '../../lib/rechten';
import { nieuwId } from '../../lib/store';
import type { Afspraak, Datum, Taak } from '../../lib/types';
import { kaartOnderdeel, wanneerKort } from '../../lib/vakantie';
import { isTaak, loopt, type KomendeAfspraak, type TaakGroep } from '../../lib/vandaag';
import { dagKort, taakLabel, type Overzicht } from './gegevens';

export interface IndelingProps { o: Overzicht }

export function BlokKop({ id, titel, link, naar }: { id: string; titel: string; link?: string; naar?: () => void }) {
  return (
    <div className="blok-kop">
      <h2 id={id} className="sectie-kop">{titel}</h2>
      {link && <button type="button" className="link blok-link" onClick={naar}>{link} <IcPijl /></button>}
    </div>
  );
}
export const AfsprakenKop = ({ o, titel }: IndelingProps & { titel: string }) => (
  <BlokKop id="h-afspraken" titel={titel} link="Agenda" naar={() => o.naarAgenda({ weergave: o.agendaWeergave, datum: o.vandaag })} />
);
export const TakenKop = ({ o, titel }: IndelingProps & { titel: string }) => (
  <BlokKop id="h-taken" titel={titel} link="Alle taken" naar={() => o.naarAgenda({ weergave: 'taken' })} />
);

export function Uitnodigingen() {
  const app = useApp();
  if (!app.lokaal) return null;
  return (
    <UitnodigingMelding lijst={app.lokaal.uitnodigingen.melding} opBekijk={app.lokaal.uitnodigingen.bekijk}
      opAlle={() => app.gaNaar('meer')} opLater={app.lokaal.uitnodigingen.later} />
  );
}

/** Een teller op een kaart: hoeveel dagen nog, of de hoeveelste dag het is. */
const Teller = ({ n, woord }: { n: number; woord: string }) => (
  <span className="aftel" aria-hidden="true"><strong>{n}</strong><small>{woord}</small></span>
);

/** De eerstvolgende verjaardag of andere bijzondere dag, met aftellen. Eén kaart, alleen als het binnen twee weken is. */
export function Aankomend({ o: { aankomend: k, toon, app } }: IndelingProps) {
  if (!toon.afspraken || !k) return null;
  const wanneer = k.dagen === 1 ? 'morgen' : `over ${k.dagen} dagen`;
  return (
    <section className="aankomend" aria-label="Om naar uit te kijken">
      <button type="button" className="aankomend-knop" onClick={() => app.openItem(k.afspraak.id)} aria-label={`${k.afspraak.titel}, ${wanneer}. Openen`}>
        <Teller n={k.dagen} woord={k.dagen === 1 ? 'dag' : 'dagen'} />
        <span className="aankomend-inhoud">
          <span className="aankomend-label"><IcSter width={13} height={13} /> Om naar uit te kijken</span>
          <span className="aankomend-titel">{k.afspraak.titel}</span>
          <span className="aankomend-sub">{langeDatumHoofdletter(k.datum)}</span>
        </span>
        <IcPijl className="aankomend-pijl" />
      </button>
    </section>
  );
}

/** Nog niets gepland, nergens: een vriendelijk begin in plaats van een leeg scherm. */
export function Begin({ o }: IndelingProps) {
  if (!o.niets) return null;
  const knop = (naam: string, soort: 'afspraak' | 'taak' | 'boodschap', icoon: ReactNode) => (
    <button type="button" className="begin-knop" onClick={() => o.app.openToevoegen(soort)}>{icoon}{naam}</button>
  );
  return (
    <section className="begin" aria-labelledby="h-begin">
      <h2 id="h-begin">Alle ruimte voor jullie plannen</h2>
      <p>Zet er iets in, dan vult dit scherm zich vanzelf.</p>
      <div className="begin-knoppen">
        {knop('Afspraak', 'afspraak', <IcAgenda />)}{knop('Taak', 'taak', <IcVink />)}{knop('Boodschap', 'boodschap', <IcBoodschappen />)}
      </div>
    </section>
  );
}

/** De bijzondere dag van vandaag ("Oma jarig"), bovenaan in de vijf nieuwe indelingen; anders de eerstvolgende. */
export function BijzondereDag({ o }: IndelingProps) {
  if (!o.toon.afspraken) return null;
  if (!o.bijzonder.length) return <Aankomend o={o} />;
  return (
    <section className="bijzonder" aria-label="Bijzondere dag">
      <span className="bijzonder-label">Bijzondere dag</span>
      {o.bijzonder.map(a => <button key={a.id} type="button" className="bijzonder-titel" onClick={() => o.app.openItem(a.id)}>{a.titel}</button>)}
    </section>
  );
}

/**
 * Review PR #56 (P2): één compacte regel, hoe veel afspraken van de hele dag er ook zijn: de eerste titel (afgekapt als die
 * lang is), een telling, en een tik opent de hele dag in de Agenda. Een privé-afspraak van een ander heet hier "Bezet".
 */
export function HeleDagRegel({ o, afspraken }: IndelingProps & { afspraken: Afspraak[] }) {
  if (!afspraken.length) return null;
  const namen = afspraken.map(a => titelVoor(a, o.ik));
  return (
    <button type="button" className="hele-dag-regel" onClick={() => o.naarAgenda({ weergave: 'dag', datum: o.vandaag })}
      aria-label={`Hele dag, ${namen.length === 1 ? '1 afspraak' : `${namen.length} afspraken`}: ${namen.join(', ')}. Naar de dag in de Agenda`}>
      <span className="hele-dag-label">Hele dag</span>
      <span className="hele-dag-titel">{namen[0]}</span>
      {namen.length > 1 && <span className="hele-dag-meer">+{namen.length - 1}</span>}
      <IcPijl className="hele-dag-pijl" />
    </button>
  );
}
/** De hele-dagafspraken zonder wat al op de kaart Bijzondere dag staat. */
export const heleDagZonderBijzonder = (o: Overzicht): Afspraak[] =>
  o.komend.heleDag.filter(a => !o.bijzonder.some(b => b.id === a.id));

/** "Nu", "Straks", of de dag als de eerstvolgende afspraak niet vandaag is. */
export const wanneerWoord = (o: Overzicht, k: KomendeAfspraak): string =>
  k.datum !== o.vandaag ? dagKort(k.datum, o.vandaag) : loopt(k.afspraak, o.nu) ? 'Nu' : 'Straks';

/** "over 1 u 40", alleen voor een afspraak van vandaag die nog moet beginnen. */
export const overStart = (o: Overzicht, k: KomendeAfspraak): string =>
  k.datum === o.vandaag && k.afspraak.start ? overTijd(o.nu, k.afspraak.start) : '';

/** De eerstvolgende afspraak als grote knop; de indeling bepaalt met CSS hoe die eruitziet. */
export function Eerstvolgende({ o, k, soort, kop }: IndelingProps & { k: KomendeAfspraak; soort: string; kop?: string }) {
  const a = k.afspraak, titel = titelVoor(a, o.ik), plek = plekVoor(a, o.ik), wanneer = wanneerWoord(o, k), over = overStart(o, k);
  return (
    <button type="button" className={`eerst ${soort}`} onClick={() => o.app.openItem(a.id)}
      aria-label={`${kop ? `${kop}: ` : ''}${wanneer}, ${titel}, ${tijdTekst(a)}. Openen`}>
      <span className="eerst-tijd">{a.start}</span>
      <span className="eerst-inhoud">
        <span className="eerst-wanneer">{kop ? `${kop} · ${wanneer.toLowerCase()}` : wanneer}{over && <span className="eerst-over">{over}</span>}</span>
        <span className="eerst-titel">{titel}</span>
        <span className="eerst-sub"><Wie ids={a.wie} />{plek && <span>{plek}</span>}</span>
      </span>
      <IcPijl className="eerst-pijl" />
    </button>
  );
}

export const Afspraken = ({ o, lijst, metDag = true }: IndelingProps & { lijst: KomendeAfspraak[]; metDag?: boolean }) => (lijst.length ? (
  <ul className="lijst compact">
    {lijst.map(k => <AfspraakRij key={`${k.datum}-${k.afspraak.id}`} a={k.afspraak} compact dag={metDag ? dagKort(k.datum, o.vandaag) : undefined} />)}
  </ul>
) : null);

export const Taken = ({ o, lijst }: IndelingProps & { lijst: { taak: Taak; groep: TaakGroep }[] }) => (lijst.length ? (
  <ul className="lijst compact">
    {lijst.map(({ taak, groep }) => <TaakRij key={taak.id} t={taak} teLaat={groep === 'te-laat'} extra={taakLabel(taak, groep, o.vandaag)} />)}
  </ul>
) : null);
/** De taken van vandaag (met wat te laat is), met hun groep. */
export const metGroep = (taken: Taak[], vandaag: Datum): { taak: Taak; groep: TaakGroep }[] =>
  taken.map(taak => ({ taak, groep: taak.datum! < vandaag ? 'te-laat' : 'vandaag' }));

const GROEP_WOORD: Record<TaakGroep, string> = {
  'te-laat': 'te laat', vandaag: 'vandaag', week: 'deze week', 'zonder-datum': 'zonder datum', later: 'later',
};
/** "Nog 2 deze week, 1 zonder datum · alle taken". */
export function TakenRest({ o, rest, weekWoord = GROEP_WOORD.week, altijd }: IndelingProps & { rest: Record<TaakGroep, number>; weekWoord?: string;
  /** Ook als er niets over is: een link naar de volledige lijst (voor een indeling zonder die link in de kop). */ altijd?: boolean }) {
  const delen = (Object.entries(rest) as [TaakGroep, number][]).filter(([, n]) => n > 0);
  if (!delen.length && !altijd) return null;
  if (!delen.length) return <button type="button" className="link uitklap-regel" onClick={() => o.naarAgenda({ weergave: 'taken' })}><span className="regel-link">Alle taken</span></button>;
  return (
    <button type="button" className="link uitklap-regel" onClick={() => o.naarAgenda({ weergave: 'taken' })}>
      <span>
        Nog{' '}
        {delen.map(([groep, n], i) => (
          <span key={groep} className={groep === 'te-laat' ? 'te-laat' : undefined}>
            {i > 0 && ', '}{n} {groep === 'week' ? weekWoord : GROEP_WOORD[groep]}
          </span>
        ))}
        {' · '}<span className="regel-link">alle taken</span>
      </span>
    </button>
  );
}

export function Afgerond({ o }: IndelingProps) {
  const [open, zetOpen] = useState(false);
  if (!o.klaar.length) return null;
  return (
    <div className="afgerond">
      <button type="button" className="link afgerond-knop" aria-expanded={open} onClick={() => zetOpen(!open)}>
        {o.klaar.length} afgerond vandaag {open ? '· verbergen' : '· tonen'}
      </button>
      {open && (
        <ul className="lijst compact" aria-label="Afgerond vandaag">
          {o.klaar.map(t => <TaakRij key={t.id} t={t} />)}
        </ul>
      )}
    </div>
  );
}

/** Hoeveel er van vandaag geregeld is, voor het hele gezin samen; nooit per persoon (principe 9). */
export function Voortgang({ o }: IndelingProps) {
  const klaar = o.klaar.length, totaal = klaar + o.taken.length;
  if (!totaal) return null;
  return (
    <div className="geregeld">
      <p>{o.taken.length ? <><strong>{klaar} van {totaal}</strong> geregeld vandaag</> : 'Alles van vandaag is gedaan.'}</p>
      <span className="geregeld-balk" aria-hidden="true"><span style={{ width: `${(100 * klaar) / totaal}%` }} /></span>
    </div>
  );
}

/** Hooguit één suggestie, en de vakantie als die speelt. */
export function Verder({ o }: IndelingProps) {
  return o.toon.verder ? <><Meegedacht o={o} />{o.vakantie && <VakantieKaart id={o.vakantie.id} />}</> : null;
}
export function Meegedacht({ o: { app, signaal, vandaag, ik } }: IndelingProps) {
  if (!signaal) return null;
  return (
    <section className="meedenker" aria-label="Meegedacht">
      <div className="meedenker-tekst">
        <p className="meedenker-vraag">{signaal.voorstel} vanavond?</p>
        <p>
          <span className="meedenker-wanneer">Morgen {signaal.afspraak.start} · {signaal.afspraak.titel}</span>
          <Wie ids={signaal.afspraak.wie} klein />
        </p>
      </div>
      <div className="meedenker-knoppen">
        <button className="knop klein" onClick={() => {
          app.toevoegen([{ id: nieuwId('t'), soort: 'taak', titel: signaal.voorstel, datum: vandaag,
            voor: ik, klaar: false }], 'Op je lijst voor vandaag gezet');
        }}>Zet op mijn lijst</button>
        <button className="knop klein stil" onClick={() => app.wegklikken(signaal.afspraak.id)}>Niet nodig</button>
      </div>
    </section>
  );
}

/** Twee korte doorkijkjes: Boodschappen en Morgen. Een leeg of verborgen onderdeel staat er niet. */
export function Doorkijk({ o }: IndelingProps) {
  const b = o.boodschappen.length, m = o.morgen;
  const kaart = (naam: string, tekst: ReactNode, naar: () => void) => (
    <button type="button" className="doorkijk-knop" onClick={naar}>
      <span className="doorkijk-naam">{naam}</span><span className="doorkijk-tekst">{tekst}</span><IcPijl className="doorkijk-pijl" />
    </button>
  );
  const toonB = o.toon.boodschappen && b > 0, toonM = o.toon.afspraken && m.length > 0;
  if (!toonB && !toonM) return null;
  return (
    <div className="doorkijk">
      {toonB && kaart('Boodschappen', `${b} te halen`, () => o.app.gaNaar('boodschappen'))}
      {toonM && kaart('Morgen', m.length === 1 ? '1 afspraak' : `${m.length} afspraken`, () => o.naarAgenda({ weergave: 'dag', datum: plusDagen(o.vandaag, 1) }))}
    </div>
  );
}

/** F8: één kaart vanaf 14 dagen vóór vertrek tot en met de laatste dag (docs/thuisplanner-vakanties.md §4.5). */
export function VakantieKaart({ id }: { id: string }) {
  const { staat, vandaag, openVakantie } = useApp();
  const v = staat.vakanties.find(x => x.id === id);
  if (!v) return null;
  const open = staat.items.filter(isTaak).filter(t => t.vakantieId === v.id && !t.klaar).length;
  const pak = staat.pakitems.filter(p => p.vakantieId === v.id);
  const ingepakt = pak.filter(p => p.ingepakt).length;
  const wanneer = wanneerKort(v, vandaag), tot = v.vertrek ? verschilInDagen(vandaag, v.vertrek) : 0;
  const delen = [open ? `${open} ${open === 1 ? 'voorbereiding' : 'voorbereidingen'} open` : '', pak.length ? `ingepakt ${ingepakt}/${pak.length}` : ''];
  const sub = delen.filter(Boolean).join(' · ');
  return (
    <section className="vakantie-kaart" aria-label="Vakantie">
      <button type="button" className="aankomend-knop" onClick={() => { kaartOnderdeel(v, vandaag); openVakantie(v.id); }}
        aria-label={`${v.naam}, ${wanneer}${sub ? `, ${sub}` : ''}. Openen`}>
        {v.vertrek && (tot > 0 ? <Teller n={tot} woord={tot === 1 ? 'dag' : 'dagen'} /> : <Teller n={1 - tot} woord={tot === 0 ? 'vertrek' : 'dag'} />)}
        <span className="aankomend-inhoud">
          <span className="aankomend-label"><IcKoffer width={14} height={14} /> {wanneer ? wanneer.charAt(0).toUpperCase() + wanneer.slice(1) : 'Vakantie'}</span>
          <span className="aankomend-titel">{v.naam}</span>
          {sub && <span className="aankomend-sub">{delen.filter(Boolean).map((d, i, alle) => <span key={d} className="heel">{d}{i < alle.length - 1 && ' · '}</span>)}</span>}
          {pak.length > 0 && <span className="vakantie-balk" aria-hidden="true"><span style={{ width: `${(100 * ingepakt) / pak.length}%` }} /></span>}
        </span>
        <IcPijl className="aankomend-pijl" />
      </button>
    </section>
  );
}
