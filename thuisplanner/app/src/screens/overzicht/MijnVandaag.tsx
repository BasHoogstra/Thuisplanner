import { useState } from 'react';
import { IcPijl, IcPunten } from '../../components/Iconen';
import { MijnVandaagVenster } from '../../components/MijnVandaagVenster';
import { titelVoor } from '../../lib/rechten';
import { kaartNaam, metKaart, type MijnKaart } from '../../lib/mijn-vandaag';
import type { Afspraak, Boodschap, Taak } from '../../lib/types';
import { DagKop, DagLijst, EerstKaart, GezinTegels, Letter, naar, useDag, type Dag } from './dag';
import { Aankomend, BijzondereDag, TakenRest, Uitnodigingen, Verder, type IndelingProps } from './delen';
import { dagKort } from './gegevens';

/** Mijn Vandaag (Vandaag Designlab, D): je eigen kaarten, in je eigen volgorde en formaat. */
export function MijnVandaag({ o }: IndelingProps) {
  const dag = useDag(o);
  const [aanpassen, zetAanpassen] = useState(false);
  const { uiterlijk: u, zet } = o.app.uiterlijk!;
  const kaarten = u.mijn.filter(k => k.aan);
  const wijzig = (id: MijnKaart['id'], deel: Partial<MijnKaart>) => zet({ mijn: metKaart(u.mijn, id, deel) });
  return (
    <>
      <DagKop o={o} dag={dag} />
      <Uitnodigingen />
      <div className="mijn-kop"><h2>Mijn Vandaag</h2>
        <button type="button" className="mijn-aanpassen" aria-haspopup="dialog" onClick={() => zetAanpassen(true)}><IcPunten width={18} height={18} />Aanpassen</button></div>
      {kaarten.length === 0 && <p className="dag-leegte">Kies onderdelen via Aanpassen.</p>}
      <div className="mijn-raster">
        {kaarten.map(k => (
          <section key={k.id} className={'mijn-kaart' + (k.half ? ' half' : '')} aria-label={kaartNaam(k.id)}>
            <div className="mijn-kaart-kop"><h3>{kaartNaam(k.id)}</h3>
              <button type="button" aria-expanded={!k.dicht} aria-label={`${k.dicht ? 'Klap uit' : 'Klap in'}: ${kaartNaam(k.id)}`} onClick={() => wijzig(k.id, { dicht: !k.dicht })}><IcPijl /></button></div>
            {!k.dicht && <Inhoud k={k} o={o} dag={dag} groter={() => wijzig(k.id, { half: false })} />}
          </section>
        ))}
      </div>
      {aanpassen && <MijnVandaagVenster naam={o.naam} kaarten={u.mijn} zet={mijn => zet({ mijn })} sluit={() => zetAanpassen(false)} />}
    </>
  );
}

function Inhoud({ k, o, dag, groter }: IndelingProps & { k: MijnKaart; dag: Dag; groter: () => void }) {
  const ga = naar(o), { leden } = o.app.huishouden;
  // Een eigen kaart toont altijd wat ze belooft, ook als dat onderdeel in de andere indelingen verborgen is.
  const alles = { ...o, toon: { afspraken: true, taken: true, boodschappen: true, verder: true } };
  if (k.id === 'gezin') {
    return !k.half ? <GezinTegels o={alles} dag={dag} /> : (
      <div className="mijn-mini"><span className="mijn-letters">{leden.slice(0, 5).map(l => <Letter key={l.id} lid={l} />)}</span>
        <strong>{leden.length === 1 ? '1 persoon' : `${leden.length} personen`}</strong><button type="button" className="dag-link" onClick={groter}>Bekijk gezin</button></div>
    );
  }
  if (k.id === 'bijzonder') {
    if (!o.bijzonder.length && !o.aankomend) return <p className="dag-leegte">De komende twee weken geen bijzondere dagen.</p>;
    return <div className={k.half ? 'mijn-smal' : undefined}>{o.bijzonder.length ? <BijzondereDag o={alles} /> : <Aankomend o={alles} />}</div>;
  }
  if (k.id === 'verder') return o.signaal || o.vakantie ? <div className={k.half ? 'mijn-smal' : undefined}><Verder o={alles} /></div> : <p className="dag-leegte">Nu niets.</p>;
  if (k.id === 'eerst' && !k.half) return <EerstKaart o={o} dag={dag} zonderLabel />;

  const lijsten: Record<Exclude<MijnKaart['id'], 'gezin' | 'bijzonder' | 'verder'>, { items: (Afspraak | Taak | Boodschap)[]; meer: { naam: string; naar: () => void }; een: string; meerv: string; leeg: string }> = {
    eerst: { items: dag.eerst ? [dag.eerst.afspraak] : [], meer: ga.agenda, een: 'afspraak', meerv: 'afspraken', leeg: 'Geen afspraken gepland.' },
    boodschappen: { items: dag.boodschappen, meer: ga.boodschappen, een: 'item', meerv: 'items', leeg: 'Niets te halen.' },
    aandacht: { items: dag.taken, meer: ga.taken, een: 'taak', meerv: 'taken', leeg: 'Alles onder controle.' },
    plan: { items: [...dag.heleDag, ...dag.komt], meer: ga.agenda, een: 'afspraak', meerv: 'afspraken', leeg: 'Vandaag niets meer gepland.' },
    later: { items: dag.later, meer: ga.agenda, een: 'afspraak', meerv: 'afspraken', leeg: 'Later vandaag niets meer.' },
    klaar: { items: dag.klaar, meer: ga.taken, een: 'afgerond', meerv: 'afgerond', leeg: 'Nog niets afgerond.' },
  };
  const l = lijsten[k.id];
  if (k.half) {
    const [i] = l.items;
    // De eerstvolgende afspraak kan ook morgen of later zijn: dan staat de dag erbij, net als op de volledige kaart.
    const op = k.id === 'eerst' && dag.eerst && dag.eerst.datum !== o.vandaag ? `${dagKort(dag.eerst.datum, o.vandaag)} ` : '';
    const tekst = i && (i.soort === 'boodschap' ? i.naam : i.soort === 'afspraak' ? `${op}${i.start ? `${i.start} ` : ''}${titelVoor(i, o.ik)}` : i.titel);
    return (
      <div className="mijn-mini"><strong>{l.items.length}</strong><span>{l.items.length === 1 ? l.een : l.meerv}</span>
        {i && <button type="button" className="dag-link" onClick={() => (l.items.length === 1 ? o.app.openItem(i.id) : l.meer.naar())}>{tekst}</button>}</div>
    );
  }
  return <><DagLijst o={o} items={l.items} max={5} meer={l.meer} leeg={l.leeg} />{k.id === 'aandacht' && <TakenRest o={alles} rest={o.restNaVandaag} />}</>;
}
