// De weergave kiezen: stijl, indeling, kleur en licht of donker. Het uitklapmenu op het Overzicht en Persoonlijke
// instellingen → Uiterlijk gebruiken dezelfde keuzes met dezelfde voorvertoningen.
import { useState } from 'react';
import { useApp } from '../lib/context';
import {
  geldendeIndeling, INDELINGEN, MODI, PALETTEN, paletKleuren, STIJLEN, type IndelingSoort, type Palet,
} from '../lib/uiterlijk';
import { IcPijl } from './Iconen';
import { Venster } from './Venster';

/** Schets van een indeling. vlak: de achtergrond, accent: de nadruk; de lichtere vlakken zijn daarvan afgeleid. */
function Schets({ indeling, vlak, accent }: { indeling: IndelingSoort; vlak: string; accent: string }) {
  // [x, y, breedte, hoogte, dekking]
  const blokken: Record<IndelingSoort, [number, number, number, number, number][]> = {
    tijdlijn: [[8, 6, 56, 13, 1], [8, 24, 8, 3, .7], [20, 23, 44, 5, .3], [8, 33, 8, 3, .7], [20, 32, 44, 5, .3], [8, 42, 8, 3, .7], [20, 41, 44, 5, .3], [17, 23, 1, 23, .6]],
    gezinsfocus: [[8, 6, 56, 11, 1], [8, 20, 56, 13, .3], [8, 36, 27, 5, .55], [37, 36, 27, 5, .55], [8, 43, 27, 5, .55], [37, 43, 27, 5, .55]],
    compact: [[8, 6, 56, 7, 1], ...[17, 22, 27, 34, 39, 44].map((y): [number, number, number, number, number] => [8, y, y === 17 || y === 34 ? 22 : 56, 3, y === 17 || y === 34 ? .8 : .3])],
    mijn: [[8, 6, 56, 12, 1], [8, 21, 27, 11, .4], [37, 21, 27, 11, .4], [8, 35, 56, 12, .25]],
    lijst: [[8, 7, 26, 4, 1], [8, 15, 56, 13, .35], [8, 32, 56, 3, .25], [8, 38, 56, 3, .25], [8, 44, 38, 3, .25]],
    gezinshub: [[8, 6, 30, 5, 1], [8, 14, 56, 9, .55], [8, 26, 27, 20, .3], [37, 26, 27, 20, .2]],
    dagritme: [[8, 7, 30, 5, 1], [54, 5, 10, 9, .8], [8, 17, 56, 1, 1], [8, 22, 9, 3, .8], [21, 22, 43, 3, .3], [8, 30, 9, 3, .8], [21, 30, 34, 3, .3], [8, 38, 9, 3, .8], [21, 38, 40, 3, .3]],
    weekplanner: [[8, 6, 56, 17, .9], ...[0, 1, 2, 3, 4, 5, 6].map((n): [number, number, number, number, number] => [8 + n * 8.2, 26, 6.5, 6, n === 2 ? .9 : .3]), [8, 36, 36, 4, .4], [8, 43, 48, 4, .25]],
    volgende: [[8, 7, 56, 24, 1], [8, 35, 6, 6, .7], [18, 36, 40, 4, .35], [8, 45, 56, 2, .25]],
    tegels: [[8, 7, 27, 18, .65], [37, 7, 27, 18, .35], [8, 28, 27, 18, .25], [37, 28, 27, 18, .5]],
  };
  return (
    <svg className="schets" viewBox="0 0 72 52" aria-hidden="true">
      <rect width="72" height="52" rx="7" fill={vlak} />
      {blokken[indeling].map(([x, y, w, h, o], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={Math.min(2.5, h / 2)} fill={accent} opacity={o} />)}
    </svg>
  );
}

export function StijlKeuze() {
  const { uiterlijk: u, zet } = useApp().uiterlijk!;
  return (
    <fieldset className="instelling-groep">
      <legend className="sectie-kop">Stijl</legend>
      <div className="schetsen">
        {STIJLEN.map(s => (
          <label key={s.id} className="schets-keuze">
            <input type="radio" name="stijl" value={s.id} checked={u.stijl === s.id} onChange={() => zet({ stijl: s.id })} />
            <Schets indeling={s.indeling} vlak={paletKleuren(s.palet).licht} accent={paletKleuren(s.palet).accent} />
            <span className="schets-naam">{s.naam}</span>
            <span className="schets-sub">{s.sub}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function IndelingKeuze() {
  const { uiterlijk: u, zet } = useApp().uiterlijk!;
  return (
    <fieldset className="instelling-groep">
      <legend className="sectie-kop">Indeling van je Overzicht</legend>
      <div className="schetsen">
        {INDELINGEN.map(i => (
          <label key={i.id} className="schets-keuze">
            <input type="radio" name="indeling" value={i.id} checked={geldendeIndeling(u) === i.id} onChange={() => zet({ indeling: i.id })} />
            <Schets indeling={i.id} vlak="var(--bg)" accent="var(--accent)" />
            <span className="schets-naam">{i.naam}</span>
            <span className="schets-sub">{i.sub}</span>
          </label>
        ))}
      </div>
      <label className="schets-volg">
        <input type="checkbox" role="switch" checked={u.indeling === 'stijl'}
          onChange={e => zet({ indeling: e.target.checked ? 'stijl' : geldendeIndeling(u) })} />
        <span>Indeling wisselt mee met de stijl</span>
      </label>
    </fieldset>
  );
}

const KLEUREN = (stijlPalet: { licht: string; accent: string }): { id: Palet; naam: string; vlak: string; accent: string }[] => [
  { id: 'stijl', naam: 'Past bij de stijl', vlak: stijlPalet.licht, accent: stijlPalet.accent },
  ...PALETTEN.map(p => ({ id: p.id, naam: p.naam, vlak: p.licht, accent: p.accent })),
];

export function KleurKeuze() {
  const { uiterlijk: u, zet } = useApp().uiterlijk!;
  return (
    <fieldset className="instelling-groep">
      <legend className="sectie-kop">Kleur</legend>
      <div className="keuzes">
        {KLEUREN(paletKleuren(STIJLEN.find(s => s.id === u.stijl)!.palet)).map(k => (
          <label key={k.id} className={'keuze' + (u.palet === k.id ? ' aan' : '')}>
            <input type="radio" className="keuze-radio" name="menu-kleur" checked={u.palet === k.id} onChange={() => zet({ palet: k.id })} />
            <span className="kleur-stip" style={{ background: k.accent }} aria-hidden="true" />{k.naam}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ModusKeuze() {
  const { uiterlijk: u, zet } = useApp().uiterlijk!;
  return (
    <fieldset className="instelling-groep">
      <legend className="sectie-kop">Licht of donker</legend>
      <div className="keuzes">
        {MODI.map(m => (
          <label key={m.id} className={'keuze' + (u.modus === m.id ? ' aan' : '')}>
            <input type="radio" className="keuze-radio" name="menu-modus" checked={u.modus === m.id} onChange={() => zet({ modus: m.id })} />{m.naam}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function WeergaveKnop() {
  const { uiterlijk } = useApp();
  const [open, zetOpen] = useState(false);
  const u = uiterlijk!.uiterlijk;
  const indeling = INDELINGEN.find(i => i.id === geldendeIndeling(u))!, stijl = STIJLEN.find(s => s.id === u.stijl)!;
  return (
    <>
      <button type="button" className="overzicht-weergave" aria-haspopup="dialog" aria-expanded={open} onClick={() => zetOpen(true)}
        aria-label={`Weergave: stijl ${stijl.naam}, indeling ${indeling.naam}`}>
        <Schets indeling={indeling.id} vlak="transparent" accent="var(--accent)" />
        Weergave <IcPijl className="overzicht-weergave-pijl" />
      </button>
      {open && <WeergaveMenu sluit={() => zetOpen(false)} />}
    </>
  );
}

export function WeergaveMenu({ sluit }: { sluit: () => void }) {
  const { voorkeuren, uiterlijk, openInstellingen } = useApp();
  // Mijn Vandaag heeft een eigen knop Aanpassen; de vier onderdelen van de instellingen gelden daar niet.
  const eigenKaarten = geldendeIndeling(uiterlijk!.uiterlijk) === 'mijn';
  return (
    <Venster titel="Weergave" sluit={sluit}>
      <div className="weergave-menu">
        <StijlKeuze />
        <IndelingKeuze />
        <KleurKeuze />
        <ModusKeuze />
        {/* Zonder persoonlijke instellingen (VITE_VOORKEUREN uit) is er geen scherm om naartoe te gaan. */}
        {voorkeuren && (
          <div className="weergave-verder">
            {!eigenKaarten && <button type="button" className="link blok-link" onClick={() => { sluit(); openInstellingen('overzicht'); }}>Onderdelen aanpassen <IcPijl /></button>}
            <button type="button" className="link blok-link" onClick={() => { sluit(); openInstellingen(''); }}>Alle instellingen <IcPijl /></button>
          </div>
        )}
      </div>
    </Venster>
  );
}
