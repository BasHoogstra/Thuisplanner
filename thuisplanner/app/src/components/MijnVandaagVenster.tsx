// Mijn Vandaag aanpassen (Vandaag Designlab, D): kaarten tonen of verbergen, verslepen en het formaat kiezen. Alles geldt meteen.
// Slepen gaat met de greep, zodat het venster zelf gewoon scrolt; de pijltjes doen hetzelfde zonder slepen.
import { useRef, useState, type PointerEvent } from 'react';
import { isMijnStandaard, kaartNaam, metKaart, MIJN_STANDAARD, verplaats, type KaartId, type MijnKaart } from '../lib/mijn-vandaag';
import { IcOmlaag, IcSluit } from './Iconen';
import { useVeegWeg, useVensterGedrag } from './Venster';

/** Zo dicht bij de rand van de lijst scrolt ze mee tijdens het slepen. */
const RAND = 44;

export function MijnVandaagVenster({ naam, kaarten, zet, sluit }: {
  naam: string; kaarten: readonly MijnKaart[]; zet: (l: readonly MijnKaart[]) => void; sluit: () => void;
}) {
  const vel = useRef<HTMLDivElement>(null), lijst = useRef<HTMLUListElement>(null), rol = useRef<HTMLDivElement>(null);
  useVensterGedrag(vel, sluit);
  const veeg = useVeegWeg(vel, sluit);
  const [sleep, zetSleep] = useState<{ id: KaartId; van: number; naar: number; dy: number; stap: number } | null>(null);
  const [gezegd, zetGezegd] = useState('');
  const loopt = useRef<{ midden: number[]; y: number; begin: number; scroll: number; raf: number } | null>(null);

  const ga = (id: KaartId, naar: number) => {
    zet(verplaats(kaarten, id, naar));
    zetGezegd(`${kaartNaam(id)} staat nu op plek ${naar + 1} van ${kaarten.length}`);
  };

  /** Waar de kaart nu hangt; de andere schuiven opzij. Pas bij loslaten verandert de volgorde echt. */
  const teken = () => {
    const l = loopt.current;
    if (!l) return;
    const ruw = l.y - l.begin + (rol.current!.scrollTop - l.scroll);
    zetSleep(s => {
      if (!s) return s;
      // Binnen de lijst blijven: een kaart die erbuiten hangt, maakt het venster steeds langer.
      const dy = Math.max(l.midden[0] - l.midden[s.van], Math.min(l.midden[l.midden.length - 1] - l.midden[s.van], ruw));
      const midden = l.midden[s.van] + dy;
      const naar = l.midden.filter((m, i) => i !== s.van && (i < s.van ? m + s.stap / 2 <= midden : m - s.stap / 2 < midden)).length;
      return { ...s, dy, naar };
    });
  };
  const scrol = () => {
    const l = loopt.current, r = rol.current;
    if (!l || !r) return;
    const b = r.getBoundingClientRect();
    const v = l.y < b.top + RAND ? -7 : l.y > b.bottom - RAND ? 7 : 0;
    if (v) { r.scrollTop += v; teken(); }
    l.raf = requestAnimationFrame(scrol);
  };
  const pak = (id: KaartId, van: number) => (e: PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const rijen = [...lijst.current!.children].map(x => x.getBoundingClientRect());
    loopt.current = { midden: rijen.map(r => r.top + r.height / 2), y: e.clientY, begin: e.clientY, scroll: rol.current!.scrollTop, raf: 0 };
    zetSleep({ id, van, naar: van, dy: 0, stap: rijen.length > 1 ? Math.abs(rijen[1].top - rijen[0].top) : 0 });
    loopt.current.raf = requestAnimationFrame(scrol);
  };
  const schuif = (e: PointerEvent<HTMLElement>) => { if (loopt.current) { loopt.current.y = e.clientY; teken(); } };
  const los = (e: PointerEvent<HTMLElement>) => {
    if (!loopt.current) return;
    cancelAnimationFrame(loopt.current.raf);
    loopt.current = null;
    if (e.type === 'pointerup' && sleep && sleep.naar !== sleep.van) ga(sleep.id, sleep.naar);
    zetSleep(null);
  };
  const opzij = (i: number) => {
    if (!sleep) return undefined;
    if (i === sleep.van) return `translateY(${sleep.dy}px)`;
    if (i > sleep.van && i <= sleep.naar) return `translateY(${-sleep.stap}px)`;
    if (i < sleep.van && i >= sleep.naar) return `translateY(${sleep.stap}px)`;
    return undefined;
  };

  return (
    <div className="laag snel-laag" onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="snel-vel" role="dialog" aria-modal="true" aria-label="Mijn Vandaag aanpassen" ref={vel} tabIndex={-1}>
        <div className="plus-greepvlak" {...veeg}>
          <span className="plus-greep" aria-hidden="true" />
          <div className="plus-kop"><h2>Mijn Vandaag</h2><button type="button" className="plus-rond" aria-label="Sluiten" onClick={sluit}><IcSluit width={18} height={18} /></button></div>
        </div>
        <div className="plus-rest" ref={rol}>
          <p className="plus-uitleg">Persoonlijke indeling voor {naam}. Sleep, kies een formaat of gebruik de pijltjes.</p>
          <ul className={'mijn-keuzes' + (sleep ? ' sleept' : '')} ref={lijst}>
            {kaarten.map((k, i) => {
              const n = kaartNaam(k.id);
              return (
                <li key={k.id} className={'mijn-keuze' + (sleep?.id === k.id ? ' vast' : '')} style={{ transform: opzij(i) }}>
                  <div className="mijn-keuze-rij">
                    <span className="mijn-greep" aria-hidden="true" title="Verslepen" onPointerDown={pak(k.id, i)} onPointerMove={schuif} onPointerUp={los} onPointerCancel={los}><i /></span>
                    <label><input type="checkbox" checked={k.aan} onChange={e => zet(metKaart(kaarten, k.id, { aan: e.target.checked }))} /><span>{n}</span></label>
                    <button type="button" className="mijn-pijl op" aria-label={`Verplaats ${n} omhoog`} disabled={i === 0} onClick={() => ga(k.id, i - 1)}><IcOmlaag width={18} height={18} /></button>
                    <button type="button" className="mijn-pijl" aria-label={`Verplaats ${n} omlaag`} disabled={i === kaarten.length - 1} onClick={() => ga(k.id, i + 1)}><IcOmlaag width={18} height={18} /></button>
                  </div>
                  <select aria-label={`Formaat ${n}`} value={k.half ? 'half' : 'vol'} onChange={e => zet(metKaart(kaarten, k.id, { half: e.target.value === 'half' }))}>
                    <option value="vol">Volledige kaart</option><option value="half">Compacte halve kaart</option>
                  </select>
                </li>
              );
            })}
          </ul>
          <p className="sr-only" role="status">{gezegd}</p>
        </div>
        <div className="mijn-voet">
          <button type="button" className="mijn-herstel" disabled={isMijnStandaard(kaarten)} onClick={() => { zet(MIJN_STANDAARD); zetGezegd('De standaardindeling is hersteld'); }}>Herstel standaard</button>
          <button type="button" className="plus-verstuur" onClick={sluit}>Klaar</button>
        </div>
      </div>
    </div>
  );
}
