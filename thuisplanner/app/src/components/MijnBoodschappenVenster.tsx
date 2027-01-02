// Mijn boodschappen aanpassen (Boodschappen Designlab, D): weergavevorm, onderdelen, volgorde. Alles geldt meteen.
import { useRef, useState } from 'react';
import { categorieNaam, type CategorieSleutel } from '../lib/categorie';
import { isMijnBoodschappenStandaard, MIJN_BOODSCHAPPEN_STANDAARD, MIJN_DELEN, MIJN_VORMEN, schuifCategorie, type MijnBoodschappen } from '../lib/boodschappen-vorm';
import { CategorieIcoon } from './CategorieIcoon';
import { IcOmlaag, IcSluit } from './Iconen';
import { useVeegWeg, useVensterGedrag } from './Venster';

export function MijnBoodschappenVenster({ m, zet, sluit }: { m: MijnBoodschappen; zet: (m: MijnBoodschappen) => void; sluit: () => void }) {
  const vel = useRef<HTMLDivElement>(null);
  useVensterGedrag(vel, sluit);
  const veeg = useVeegWeg(vel, sluit);
  const [gezegd, zetGezegd] = useState('');
  const schuif = (c: CategorieSleutel, stap: -1 | 1) => {
    const volgorde = schuifCategorie(m.volgorde, c, stap);
    zet({ ...m, volgorde });
    zetGezegd(`${categorieNaam(c)} staat nu op plek ${volgorde.indexOf(c) + 1} van ${volgorde.length}`);
  };
  return (
    <div className="laag snel-laag" onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="snel-vel" role="dialog" aria-modal="true" aria-label="Mijn boodschappen aanpassen" ref={vel} tabIndex={-1}>
        <div className="plus-greepvlak" {...veeg}>
          <span className="plus-greep" aria-hidden="true" />
          <div className="plus-kop"><h2>Mijn boodschappen</h2><button type="button" className="plus-rond" aria-label="Sluiten" onClick={sluit}><IcSluit width={18} height={18} /></button></div>
        </div>
        <div className="plus-rest bv-instel">
          <p className="plus-uitleg">Alleen jouw indeling verandert. De boodschappenlijst blijft voor iedereen hetzelfde.</p>
          <h3 id="bv-vorm">Weergave</h3>
          <div className="bv-vormen" role="group" aria-labelledby="bv-vorm">
            {MIJN_VORMEN.map(v => (
              <button key={v.id} type="button" aria-pressed={m.vorm === v.id} onClick={() => zet({ ...m, vorm: v.id })}>
                <span className={`bv-mini vorm-${v.id}`} aria-hidden="true"><i /><i /><i /><i /></span>{v.naam}
              </button>
            ))}
          </div>
          <h3 id="bv-delen">Onderdelen</h3>
          <div className="bv-delen" role="group" aria-labelledby="bv-delen">
            {MIJN_DELEN.map(d => (
              <label key={d.id}><span>{d.naam}</span><input type="checkbox" checked={m[d.id]} onChange={e => zet({ ...m, [d.id]: e.target.checked })} /></label>
            ))}
          </div>
          <h3 id="bv-eerst">Volgorde van onderdelen</h3>
          <div className="segment twee boodschap-lijsten" role="group" aria-labelledby="bv-eerst">
            {[false, true].map(later => (
              <button key={String(later)} type="button" className={'segment-knop' + (m.laterEerst === later ? ' aan' : '')} aria-pressed={m.laterEerst === later} onClick={() => zet({ ...m, laterEerst: later })}>
                {later ? 'Voor later eerst' : 'Nu nodig eerst'}
              </button>
            ))}
          </div>
          <h3 id="bv-volgorde">Volgorde van categorieën</h3>
          <ol className="bv-volgorde" aria-labelledby="bv-volgorde">
            {m.volgorde.map((c, i) => {
              const n = categorieNaam(c);
              return (
                <li key={c}>
                  <CategorieIcoon c={c} /><span>{n}</span>
                  <button type="button" className="mijn-pijl op" aria-label={`Verplaats ${n} omhoog`} disabled={i === 0} onClick={() => schuif(c, -1)}><IcOmlaag width={18} height={18} /></button>
                  <button type="button" className="mijn-pijl" aria-label={`Verplaats ${n} omlaag`} disabled={i === m.volgorde.length - 1} onClick={() => schuif(c, 1)}><IcOmlaag width={18} height={18} /></button>
                </li>
              );
            })}
          </ol>
          <p className="sr-only" role="status">{gezegd}</p>
        </div>
        <div className="mijn-voet">
          <button type="button" className="mijn-herstel" disabled={isMijnBoodschappenStandaard(m)} onClick={() => { zet(MIJN_BOODSCHAPPEN_STANDAARD); zetGezegd('De standaardindeling is hersteld'); }}>Herstel standaard</button>
          <button type="button" className="plus-verstuur" onClick={sluit}>Klaar</button>
        </div>
      </div>
    </div>
  );
}
