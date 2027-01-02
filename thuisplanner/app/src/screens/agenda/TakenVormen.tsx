// Taken Designlab (goedgekeurd door Bas, 30 december 2026): A Focus, B Per onderwerp en C Voortgang. Dezelfde taken, hetzelfde
// vinkje en hetzelfde gezinsfilter als de lijst (TakenWeergave); alleen de opbouw verschilt.
import { useState, type ReactNode } from 'react';
import { IcAgenda, IcKoffer, IcMeer, IcMensen, IcPijl, IcPlan, IcSchuiven, IcSpullen, IcTaak, IcVink } from '../../components/Iconen';
import { Leeg } from '../../components/Leeg';
import { SyncLabel } from '../../components/Lokaal';
import { Vinkje } from '../../components/Rijen';
import { Venster } from '../../components/Venster';
import { ZonderDatum } from '../../components/ZonderDatum';
import { useApp } from '../../lib/context';
import { dagLabel, dagLabelKort } from '../../lib/datum';
import { filterKeuzes, zelfdeFilter } from '../../lib/filter';
import { taakMensen } from '../../lib/mensen';
import { plannenAan } from '../../lib/plan';
import { klaarVoorVandaag, ONDERWERPEN, onderwerpVan, perOnderwerp, takenOverzicht, type Onderwerp, type TakenOverzicht } from '../../lib/taken-vorm';
import type { LidId, Taak } from '../../lib/types';
import { TAKENVORMEN } from '../../lib/uiterlijk';
import { achterstand } from '../../lib/vandaag';
import { Letter } from '../overzicht/dag';

export type Meer = (t: Taak, bij: HTMLElement) => void;
export const taken = (n: number) => `${n} ${n === 1 ? 'taak' : 'taken'}`;
export const ICOON: Record<Onderwerp, typeof IcTaak> = { overig: IcTaak, vakanties: IcKoffer, plannen: IcPlan, spullen: IcSpullen };

/** De knop in de kop van Taken: welke weergave jij wilt zien. Zonder Uiterlijk (VITE_UITERLIJK uit) is er geen keuze. */
export function TakenVormKnop() {
  const { uiterlijk, zetAgenda } = useApp();
  const [open, zetOpen] = useState<HTMLElement | null>(null);
  if (!uiterlijk) return null;
  const nu = TAKENVORMEN.find(v => v.id === uiterlijk.uiterlijk.taken)!;
  return (
    <>
      <button type="button" className="icoonknop" aria-haspopup="dialog" aria-label={`Taken tonen als: ${nu.naam}`} onClick={e => zetOpen(e.currentTarget)}><IcSchuiven /></button>
      {open && (
        <Venster titel="Taken tonen als" sluit={() => zetOpen(null)} bij={open}>
          <ul className="lijst">
            {TAKENVORMEN.map(v => (
              <li key={v.id} className="rij">
                <button type="button" className="rij-knop weergave-keuze" aria-pressed={v === nu} onClick={() => { uiterlijk.zet({ taken: v.id }); zetAgenda({ takenAlles: false }); zetOpen(null); }}>
                  <span className="rij-inhoud"><span className="rij-titel">{v.naam}</span><span className="rij-sub">{v.sub}</span></span>
                  {v === nu && <IcVink className="weergave-gekozen" />}
                </button>
              </li>
            ))}
          </ul>
          <p className="stil-tekst tv-uitleg">Alleen jij ziet deze keuze{uiterlijk.bewaard ? ', op dit toestel' : ''}. De taken blijven voor iedereen hetzelfde.</p>
        </Venster>
      )}
    </>
  );
}

/** Het gezinsfilter van de Agenda, als rij boven de taken. */
export function WieStrook() {
  const { agenda, zetAgenda, huishouden, lid } = useApp();
  const keuzes = filterKeuzes(huishouden.leden);
  if (!keuzes.length) return null;
  return (
    <div className="wie-strook" role="group" aria-label="Wiens taken">
      {keuzes.map(k => {
        const l = typeof k.filter === 'string' ? lid(k.filter) : undefined;
        return (
          <button key={k.id} type="button" className="wie-chip" aria-pressed={zelfdeFilter(agenda.filter, k.filter)} onClick={() => zetAgenda({ filter: k.filter })}>
            <span>{l ? <Letter lid={l} /> : <IcMensen width={16} height={16} />}{k.naam}</span>
          </button>
        );
      })}
    </div>
  );
}

function Mensen({ ids }: { ids: LidId[] }) {
  const { lid } = useApp();
  const leden = ids.flatMap(id => lid(id) ?? []);
  if (!leden.length) return null;
  return <span className="tv-wie"><Letter lid={leden[0]} />{leden.length > 1 && <i aria-hidden="true">+{leden.length - 1}</i>}<span className="sr-only">{leden.map(l => l.naam).join(' en ')}</span></span>;
}

/**
 * Eén taak: afvinken, openen en het snelmenu. onderwerp: met het label erbij (niet onder de kop van dat onderwerp zelf).
 * kort: op één regel, met alleen de dag. smal: alleen het vinkje en de titel, voor een halve kaart.
 */
export function Rij({ t, meer, onderwerp = true, kort, smal, children }: { t: Taak; meer: Meer; onderwerp?: boolean; kort?: boolean; smal?: boolean; children?: ReactNode }) {
  const { wissel, openItem, staat, vandaag } = useApp();
  const w = onderwerpVan(t, staat), Icoon = ICOON[w.id];
  const laat = t.klaar ? '' : achterstand(t, vandaag);
  const dag = laat ? 'te laat' : t.datum ? dagLabelKort(t.datum, vandaag) : '';
  const extra = [t.datum ? dagLabel(t.datum, vandaag) : 'Zonder datum', t.bezig && !t.klaar && 'Bezig', !onderwerp && w.naam].filter(Boolean).join(' · ');
  return (
    <li className={'dag-rij tv-rij' + (t.klaar ? ' klaar' : '')}>
      <button type="button" className="vink-knop" role="checkbox" aria-checked={t.klaar ? true : t.bezig ? 'mixed' : false} disabled={!!t.sync}
        aria-label={t.titel} onClick={() => wissel(t.id, t.klaar ? `${t.titel} weer open` : `${t.titel} afgerond`)}>
        <Vinkje aan={t.klaar} half={t.bezig} />
      </button>
      <button type="button" className="dag-open" onClick={() => openItem(t.id)} aria-label={`${t.titel} openen`}>
        <span className="dag-tekst">
          <b>{t.titel}</b>
          {smal || kort ? (!!(t.sync || (kort && !smal && dag)) && <small>{kort && !smal && <span className={laat ? 'te-laat' : undefined}>{dag}</span>}<SyncLabel sync={t.sync} /></small>) : <small>
            {onderwerp && w.id !== 'overig' && <span className="tv-label"><Icoon width={13} height={13} />{w.naam ?? ONDERWERPEN.find(x => x.id === w.id)!.naam}</span>}
            <span>{laat ? <span className="te-laat">te laat, {laat}{t.bezig ? ' · Bezig' : ''}</span> : extra}</span>
            <SyncLabel sync={t.sync} />
          </small>}
        </span>
        {!smal && <Mensen ids={taakMensen(t)} />}
      </button>
      {!t.sync && !smal && <button type="button" className="rij-meer" aria-haspopup="dialog" aria-label={`Meer voor ${t.titel}`} onClick={e => meer(t, e.currentTarget)}><IcMeer width={20} height={20} /></button>}
      {children}
    </li>
  );
}

/** Een lijst met een grens, zodat een druk gezin geen eindeloze pagina krijgt. De rest is één tik weg. */
export function Lijst({ lijst, naam, max = 8, precies, los, rij }: { lijst: Taak[]; naam: string; max?: number; /** Ook één taak te veel gaat achter de knop. */ precies?: boolean; los?: boolean; rij: (t: Taak) => ReactNode }) {
  const [alles, zetAlles] = useState(false);
  if (!lijst.length) return null;
  // Eén verborgen taak achter een knop is geen winst.
  const teVeel = lijst.length > max + (precies ? 0 : 1);
  const kort = !alles && teVeel;
  return (
    <>
      <ul className={'dag-lijst' + (los ? ' los' : '')} aria-label={naam}>{(kort ? lijst.slice(0, max) : lijst).map(rij)}</ul>
      {teVeel && <button type="button" className="dag-link" aria-expanded={alles} onClick={() => zetAlles(!alles)}>{alles ? 'Minder tonen' : `Nog ${taken(lijst.length - max)}`}<span className="sr-only"> bij {naam}</span></button>}
    </>
  );
}

function Sectie({ titel, lijst, laat, meer }: { titel: string; lijst: Taak[]; laat?: boolean; meer: Meer }) {
  if (!lijst.length) return null;
  return (
    <section className={'dag-sectie' + (laat ? ' tv-laat' : '')} aria-label={titel}>
      <div className="dag-sectie-kop"><h2>{titel}</h2><small>{taken(lijst.length)}</small></div>
      <Lijst lijst={lijst} naam={titel} rij={t => <Rij key={t.id} t={t} meer={meer} />} />
    </section>
  );
}

/** Wat eerder deze week is afgerond, ingeklapt. */
function Eerder({ lijst, meer }: { lijst: Taak[]; meer: Meer }) {
  const [open, zetOpen] = useState(false);
  if (!lijst.length) return null;
  return (
    <div className="dag-klaar">
      <button type="button" aria-expanded={open} onClick={() => zetOpen(!open)}><Vinkje aan /><span>{lijst.length} eerder deze week afgerond</span><IcPijl className={'dag-pijl' + (open ? ' open' : '')} /></button>
      {open && <Lijst lijst={lijst} naam="Eerder afgerond" rij={t => <Rij key={t.id} t={t} meer={meer} />} />}
    </div>
  );
}

/** Hoe ver vandaag is: van het gezin, nooit per persoon (principe 9). */
export function VandaagStand({ o, label }: { o: TakenOverzicht; label?: ReactNode }) {
  const { vandaag } = useApp();
  const n = o.vandaag.length, klaar = klaarVoorVandaag(o, vandaag).length, totaal = n + klaar;
  return (
    <div className="dag-eerst">
      {label}
      <span className="dag-eerst-titel">{n ? `${n} nog te doen` : klaar ? 'Klaar voor vandaag' : 'Niets voor vandaag'}</span>
      {(totaal > 0 || o.teLaat.length > 0) && <span className="dag-eerst-sub">{[totaal > 0 && `${klaar} van ${totaal} afgerond`, o.teLaat.length > 0 && `${o.teLaat.length} te laat`].filter(Boolean).join(' · ')}</span>}
      {totaal > 0 && <span className="tv-balk" aria-hidden="true"><span style={{ width: `${(100 * klaar) / totaal}%` }} /></span>}
    </div>
  );
}

interface VormProps { o: TakenOverzicht; meer: Meer }

function Focus({ o, meer }: VormProps) {
  // Wat geen datum heeft, staat onderaan bij Zonder datum.
  const afgerond = o.klaarVandaag.filter(t => t.datum);
  return (
    <>
      <VandaagStand o={o} label={<span className="dag-eerst-label"><IcAgenda width={18} height={18} />Vandaag</span>} />
      <Sectie titel="Te laat" lijst={o.teLaat} laat meer={meer} />
      <Sectie titel="Vandaag" lijst={o.vandaag} meer={meer} />
      <Sectie titel="Binnenkort" lijst={o.later} meer={meer} />
      <Sectie titel="Afgerond" lijst={afgerond} meer={meer} />
      <Eerder lijst={o.klaarEerder.filter(t => t.datum)} meer={meer} />
      <ZonderDatum meer={meer} />
    </>
  );
}

function PerOnderwerp({ o, meer }: VormProps) {
  const { staat, openSpullen, openVakantie, openPlan } = useApp();
  const naar: Partial<Record<Onderwerp, () => void>> = {
    vakanties: () => openVakantie(null), plannen: () => openPlan(null), spullen: () => openSpullen(''),
  };
  return (
    <>
      {perOnderwerp(o, staat).map(w => {
        const Icoon = ICOON[w.id], doe = naar[w.id];
        const kop = (
          <>
            <span className={`tv-icoon ${w.id}`} aria-hidden="true"><Icoon width={20} height={20} /></span>
            <span className="dag-tekst"><b>{w.naam}</b><small>{w.open.length ? `${w.open.length} openstaande ${w.open.length === 1 ? 'taak' : 'taken'}` : 'Niets meer open'}</small></span>
          </>
        );
        return (
          <section key={w.id} className="dag-blok tv-onderwerp" aria-label={w.naam}>
            <h2>{doe ? <button type="button" className="tv-kop" onClick={doe} aria-label={`${w.naam}, ${w.open.length} open. Naar ${w.naam.toLowerCase()}`}>{kop}<IcPijl className="dag-pijl" /></button> : <span className="tv-kop">{kop}</span>}</h2>
            <Lijst lijst={[...w.open, ...w.klaar]} naam={w.naam} rij={t => <Rij key={t.id} t={t} meer={meer} onderwerp={false} />} />
          </section>
        );
      })}
      <Eerder lijst={o.klaarEerder} meer={meer} />
    </>
  );
}

function Voortgang({ o, meer }: VormProps) {
  const app = useApp();
  const [wacht, zetWacht] = useState<ReadonlySet<string>>(new Set());
  // Bezig wordt alleen bewaard als de planvelden er zijn (lib/lokaal/omzetten.ts); anders is er niets om op te starten.
  const metBezig = plannenAan(app);
  const klaar = [...o.klaarVandaag, ...o.klaarEerder];
  async function start(t: Taak) {
    if (wacht.has(t.id)) return;
    zetWacht(s => new Set(s).add(t.id));
    try { await app.bijwerken({ ...t, bezig: true }, `${t.titel} is bezig`); } finally { zetWacht(s => new Set([...s].filter(id => id !== t.id))); }
  }
  const banen = [
    { id: 'open', naam: 'Te doen', lijst: o.open.filter(t => !t.bezig || !metBezig), actie: metBezig ? 'Start taak' : 'Afronden', leeg: 'Niets meer te doen' },
    ...(metBezig ? [{ id: 'bezig', naam: 'Bezig', lijst: o.open.filter(t => t.bezig), actie: 'Afronden', leeg: 'Nog niets begonnen' }] : []),
    { id: 'klaar', naam: 'Afgerond', lijst: klaar, actie: 'Heropenen', leeg: 'Deze week nog niets afgerond' },
  ];
  const doe = (actie: string, t: Taak) => (actie === 'Start taak' ? void start(t) : app.wissel(t.id, actie === 'Heropenen' ? `${t.titel} weer open` : `${t.titel} afgerond`));
  return (
    <>
      <ul className="tv-tellers" aria-label="Aantal taken per stand">{banen.map(b => <li key={b.id}><strong>{b.lijst.length}</strong> {b.naam}</li>)}</ul>
      {banen.map(b => (
        <section key={b.id} className={`tv-baan ${b.id}`} aria-label={b.naam}>
          <div className="dag-sectie-kop"><h2>{b.naam}</h2><small aria-hidden="true">{b.lijst.length}</small></div>
          {!b.lijst.length && <p className="dag-leegte">{b.leeg}</p>}
          <Lijst lijst={b.lijst} naam={b.naam} max={b.id === 'klaar' ? 4 : 8} los rij={t => (
            <Rij key={t.id} t={t} meer={meer}>
              <button type="button" className="tv-stap" disabled={!!t.sync || wacht.has(t.id)} aria-label={`${b.actie}: ${t.titel}`} onClick={() => doe(b.actie, t)}><span>{b.actie}<IcPijl width={14} height={14} /></span></button>
            </Rij>
          )} />
        </section>
      ))}
    </>
  );
}

export function TakenVorm({ vorm, meer }: { vorm: 'focus' | 'onderwerp' | 'voortgang'; meer: Meer }) {
  const { staat, agenda, vandaag } = useApp();
  const o = takenOverzicht(staat, agenda.filter, vandaag);
  const Vorm = { focus: Focus, onderwerp: PerOnderwerp, voortgang: Voortgang }[vorm];
  const leeg = !o.open.length && !o.klaarVandaag.length;
  return (
    <>
      {leeg && <Leeg icoon={<IcVink width={26} height={26} />} titel="Geen open taken" tekst="Schiet je iets te binnen? Typ het hierboven." />}
      {(!leeg || o.klaarEerder.length > 0) && (leeg ? <Eerder lijst={o.klaarEerder} meer={meer} /> : <Vorm o={o} meer={meer} />)}
    </>
  );
}
