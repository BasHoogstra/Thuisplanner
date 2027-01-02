// Mijn taken (Taken Designlab, variant D; goedgekeurd door Bas, 30 december 2026): je eigen onderdelen, in je eigen volgorde en
// formaat. Dezelfde taken, rijen en vinkjes als in de andere weergaven (TakenVormen); wat je verbergt, blijft te vinden via
// "Alle taken bekijken" (besluit 19).
import { useState, type ReactNode } from 'react';
import { IcMeer, IcPijl, IcVink } from '../../components/Iconen';
import { KaartenVenster } from '../../components/KaartenVenster';
import { Leeg } from '../../components/Leeg';
import { useApp } from '../../lib/context';
import { metKaart } from '../../lib/kaarten';
import { aantalIn, deelNaam, DEELVORMEN, isTakenStandaard, TAKEN_STANDAARD, takenVanDeel, verborgenTaken, type DeelId, type MijnTaken as Indeling, type TakenDeel } from '../../lib/mijn-taken';
import { takenOverzicht, type Onderwerp } from '../../lib/taken-vorm';
import type { Taak } from '../../lib/types';
import { ICOON, Lijst, Rij, taken, VandaagStand, type Meer } from './TakenVormen';

const isOnderwerp = (id: DeelId): id is Onderwerp => id in ICOON;

/** snel: de regel "Nieuwe taak voor vandaag"; staat ze uit, dan blijft alleen een niet opgeslagen taak zichtbaar. */
export function MijnTaken({ meer, snel, alles }: { meer: Meer; snel: (aan: boolean) => ReactNode; alles: () => void }) {
  const { staat, agenda, vandaag, lid, huishouden, uiterlijk } = useApp();
  const [aanpassen, zetAanpassen] = useState(false);
  const { mijnTaken: mijn } = uiterlijk!.uiterlijk;
  const zet = (deel: Partial<Indeling>) => uiterlijk!.zet({ mijnTaken: { ...mijn, ...deel } });
  const wijzig = (id: DeelId, deel: Partial<TakenDeel>) => zet({ delen: metKaart(mijn.delen, id, deel) });

  const o = takenOverzicht(staat, agenda.filter, vandaag);
  const van = (id: DeelId) => takenVanDeel(id, o, staat, vandaag);
  const leeg = !o.open.length && !o.klaarVandaag.length;
  const aan = mijn.delen.filter(d => d.aan), metSnel = aan.some(d => d.id === 'snel');
  // Niets te doen: één rustige tekst in plaats van een rij lege kaarten.
  const zicht = leeg ? aan.filter(d => d.id === 'snel' || (d.id === 'klaar' && o.klaarEerder.length > 0)) : aan;
  const weg = verborgenTaken(mijn.delen, o, staat, vandaag), wegLaat = weg.filter(t => t.datum && t.datum < vandaag).length;
  const kort = mijn.vorm === 'compact';

  return (
    <div className={'mijn-taken' + (kort ? ' compact' : '')}>
      <div className="mijn-kop"><h2>Mijn taken</h2>
        <button type="button" className="mijn-aanpassen" aria-haspopup="dialog" onClick={() => zetAanpassen(true)}><IcMeer width={18} height={18} />Aanpassen</button></div>
      {!metSnel && snel(false)}
      {aan.length === 0 && <p className="dag-leegte">Kies onderdelen via Aanpassen.</p>}
      <div className="mijn-raster">
        {zicht.map(d => (d.id === 'snel'
          ? <section key={d.id} className="mt-snel" aria-label={deelNaam(d.id)}>{snel(true)}</section>
          : <Onderdeel key={d.id} d={d} lijst={van(d.id)} kort={kort} meer={meer} klap={() => wijzig(d.id, { dicht: !d.dicht })}
              stand={d.id === 'vandaag' && !d.half ? <VandaagStand o={o} /> : null} />))}
      </div>
      {leeg && <Leeg icoon={<IcVink width={26} height={26} />} titel="Geen open taken" tekst={metSnel ? 'Schiet je iets te binnen? Typ het hierboven.' : 'Er staat niets meer open.'} />}
      <button type="button" id="mt-alles" className="mt-alles" onClick={alles}>
        <span><b>Alle taken bekijken</b>{weg.length
          ? `${taken(weg.length)} ${weg.length === 1 ? 'staat' : 'staan'} in onderdelen die je hebt verborgen${wegLaat ? `, waarvan ${wegLaat} te laat` : ''}`
          : agenda.filter === null ? 'De hele lijst van het gezin' : 'De hele lijst'}</span>
        <IcPijl width={16} height={16} />
      </button>
      {aanpassen && (
        <KaartenVenster titel="Mijn taken" kaartNaam={deelNaam} kaarten={mijn.delen} zet={delen => zet({ delen })} sluit={() => zetAanpassen(false)}
          uitleg={`Persoonlijke indeling voor ${lid(huishouden.ik)?.naam ?? 'jou'}. Alleen jij ziet dit${uiterlijk!.bewaard ? ', op dit toestel' : ''}; de taken blijven voor iedereen hetzelfde.`}
          isStandaard={isTakenStandaard(mijn)} herstel={() => zet(TAKEN_STANDAARD)}
          boven={(
            <div className="mt-vorm"><b>Vorm</b>
              <Segment naam="Vorm" keuzes={DEELVORMEN} nu={mijn.vorm} kies={vorm => zet({ vorm })} />
            </div>
          )}
          bij={d => {
            const n = d.aan ? 0 : aantalIn(d.id, van(d.id));
            return n > 0 && <span className="mt-bij">{taken(n)}</span>;
          }}
          opties={(d, naam) => d.aan && d.id !== 'snel' && (
            <div className="mt-opties">
              <Segment naam={`Breedte ${naam}`} keuzes={[{ id: 'breed', naam: 'Breed' }, { id: 'half', naam: 'Half' }]} nu={d.half ? 'half' : 'breed'} kies={b => wijzig(d.id, { half: b === 'half' })} />
              <button type="button" className="mt-dicht" aria-pressed={d.dicht} onClick={() => wijzig(d.id, { dicht: !d.dicht })}>
                {d.dicht && <IcVink width={14} height={14} />}{d.dicht ? 'Ingeklapt' : 'Inklappen'}{' '}<span className="sr-only">{naam}</span>
              </button>
            </div>
          )} />
      )}
    </div>
  );
}

function Segment<K extends string>({ naam, keuzes, nu, kies }: { naam: string; keuzes: { id: K; naam: string }[]; nu: K; kies: (k: K) => void }) {
  return (
    <div className="segment twee" role="group" aria-label={naam}>
      {keuzes.map(k => <button key={k.id} type="button" className={'segment-knop' + (k.id === nu ? ' aan' : '')} aria-pressed={k.id === nu} onClick={() => kies(k.id)}>{k.naam}</button>)}
    </div>
  );
}

function Onderdeel({ d, lijst, kort, meer, klap, stand }: { d: TakenDeel; lijst: Taak[]; kort: boolean; meer: Meer; klap: () => void; stand: ReactNode }) {
  const naam = deelNaam(d.id), Icoon = isOnderwerp(d.id) && !d.half ? ICOON[d.id] : null;
  return (
    <section className={'mijn-kaart' + (d.half ? ' half' : '') + (d.dicht ? ' dicht' : '') + (d.id === 'laat' ? ' laat' : '')} aria-label={naam}>
      <div className="mijn-kaart-kop">
        {Icoon && <span className={`tv-icoon ${d.id}`} aria-hidden="true"><Icoon width={17} height={17} /></span>}
        <h3>{naam} <span className="mt-tel">{aantalIn(d.id, lijst)}</span></h3>
        <button type="button" aria-expanded={!d.dicht} aria-label={`${d.dicht ? 'Klap uit' : 'Klap in'}: ${naam}`} onClick={klap}><IcPijl /></button>
      </div>
      {!d.dicht && (
        <>
          {stand}
          {!lijst.length && !stand && <p className="mt-leeg">Niets hier</p>}
          <Lijst key={d.half ? 'half' : 'breed'} lijst={lijst} naam={naam} max={d.half ? 3 : 8} precies={d.half}
            rij={t => <Rij key={t.id} t={t} meer={meer} onderwerp={!isOnderwerp(d.id)} kort={kort} smal={d.half} />} />
        </>
      )}
    </section>
  );
}
