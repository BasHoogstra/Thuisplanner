// Centraal zoeken: het zwevende zoekvenster (Zoek Designlab, variant B; 29 december 2026). Het opent op de helft van het
// scherm, groeit mee met de uitkomsten tot driekwart, en laat zich slepen: omhoog voor meer ruimte, omlaag om te sluiten.
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { plannenAan } from '../lib/plan';
import { useZichtbaarScherm } from '../lib/scherm';
import { useSpullen } from '../lib/spullen/opslag';
import { bewaarRecent, leesRecent, maakZoekindex, metRecent, suggesties, zoek, ZOEK_CATEGORIEEN, type ZoekCategorie, type ZoekSoort, type ZoekUitkomst } from '../lib/zoeken';
import { IcAgenda, IcDocument, IcDoos, IcKlok, IcKoffer, IcNavBoodschappen, IcPijl, IcPlan, IcSluit, IcTaak, IcZoek } from './Iconen';
import { useVensterGedrag } from './Venster';

const HALF = .5, MEEST = .75, MINST_PX = 250;
/** Meer uitkomsten per categorie tekenen we niet: dan helpt verder typen meer dan verder scrollen. */
const MAX_PER_GROEP = 50;
const ICOON: Record<ZoekSoort, typeof IcAgenda> = {
  afspraak: IcAgenda, vakantie: IcKoffer, taak: IcTaak, plan: IcPlan, spul: IcDoos, document: IcDocument, boodschap: IcNavBoodschappen,
};

/** De demo onthoudt zoekopdrachten alleen tot de pagina sluit. */
const demoRecent = new Map<string, string[]>();

export function Zoekvenster({ sluit }: { sluit: () => void }) {
  const app = useApp();
  const { staat, huishouden, vandaag, lokaal } = app;
  const gegevens = useSpullen()?.gegevens ?? null;
  const [tekst, zetTekst] = useState('');
  const [categorie, zetCategorie] = useState<ZoekCategorie | null>(null);
  const [recent, zetRecentStaat] = useState(() => (lokaal ? leesRecent(huishouden.ik) : demoRecent.get(huishouden.ik) ?? []));
  const vel = useRef<HTMLDivElement>(null), veld = useRef<HTMLInputElement>(null);
  const plannen = plannenAan(app);

  const index = useMemo(() => maakZoekindex({ gegevens: staat, spullen: gegevens, huishouden, vandaag, plannen }),
    // Alleen de gegevens tellen: een melding of een weggeklikte hint verandert de staat ook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [staat.items, staat.vakanties, staat.pakitems, staat.plannen, gegevens, huishouden, vandaag, plannen]);
  const zoekt = tekst.trim() !== '';
  const uitkomsten = useMemo(() => zoek(index, tekst, categorie), [index, tekst, categorie]);
  const voorstellen = useMemo(() => suggesties(index, categorie), [index, categorie]);
  const categorieen = ZOEK_CATEGORIEEN.filter(c => gegevens || (c.id !== 'spullen' && c.id !== 'documenten'));

  const zetRecent = (lijst: string[]) => {
    zetRecentStaat(lijst);
    if (lokaal) bewaarRecent(huishouden.ik, lijst); else demoRecent.set(huishouden.ik, lijst);
  };
  const open = (u: ZoekUitkomst) => {
    if (zoekt) zetRecent(metRecent(recent, tekst));
    sluit();
    // Eerst het onderdeel, dan het item: sluit je het item, dan sta je waar het hoort.
    if (u.soort === 'afspraak') { app.zetAgenda({ weergave: 'dag', datum: u.datum!, filter: null }); app.gaNaar('agenda'); app.openItem(u.id); }
    else if (u.soort === 'taak') { app.zetAgenda({ weergave: 'taken', filter: null }); app.gaNaar('agenda'); app.openItem(u.id); }
    else if (u.soort === 'boodschap') { app.gaNaar('boodschappen'); app.openItem(u.id); }
    else if (u.soort === 'vakantie') app.openVakantie(u.id);
    else if (u.soort === 'plan') app.openPlan(u.id);
    else app.openSpullen(`${u.soort}/${encodeURIComponent(u.id)}`);
  };

  const { stijl, laagStijl, toetsenbord, greep, groot, wissel, stap } = useHoogte(vel, zoekt, sluit, `${tekst}|${categorie}|${uitkomsten.length}`);
  // Met een muis meteen typen. Op een telefoon opent het toetsenbord pas als je het veld aantikt: anders zie je de recente
  // zoekopdrachten en suggesties niet.
  useLayoutEffect(() => { if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) veld.current?.focus({ preventScroll: true }); }, []);
  useVensterGedrag(vel, sluit);

  const opGreep = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    stap(e.key === 'ArrowUp' ? 1 : -1);
  };
  const lijst = (l: ZoekUitkomst[]) => (
    <ul className="zoek-lijst">{l.slice(0, MAX_PER_GROEP).map(u => <Rij key={u.sleutel} u={u} open={() => open(u)} />)}</ul>
  );

  return (
    <div className={'laag zoek-laag' + (toetsenbord ? ' met-toetsenbord' : '')} style={laagStijl} onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="zoek-vel" role="dialog" aria-modal="true" aria-label="Zoeken" ref={vel} tabIndex={-1} style={stijl}>
        <div className="zoek-greepvlak" {...greep}>
          <button type="button" className="zoek-greep" aria-label="Zoekvenster vergroten of verkleinen" aria-expanded={groot} onClick={wissel} onKeyDown={opGreep} />
          <div className="zoek-kop">
            <h2>Zoeken</h2>
            <button type="button" className="zoek-sluit" aria-label="Sluiten" onClick={sluit}><IcSluit /></button>
          </div>
        </div>
        <form className="zoek-veld" role="search" onSubmit={e => { e.preventDefault(); zetRecent(metRecent(recent, tekst)); veld.current?.blur(); vel.current?.focus(); }}>
          <IcZoek />
          <input ref={veld} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            aria-label="Zoek in Thuisplanner" placeholder="Waar ben je naar op zoek?" value={tekst} onChange={e => zetTekst(e.target.value)} />
          {tekst && <button type="button" className="zoek-wis" aria-label="Wis zoekopdracht" onClick={() => { zetTekst(''); veld.current?.focus(); }}><IcSluit /></button>}
        </form>
        <div className="zoek-binnen">
          <div className="zoek-inhoud">
            <div className="zoek-chips" role="group" aria-label="Categorie">
              {[{ id: null, naam: 'Alles' }, ...categorieen].map(c => (
                <button key={c.naam} type="button" className="zoek-chip" aria-pressed={categorie === c.id}
                  onClick={e => { zetCategorie(c.id); e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }}><span>{c.naam}</span></button>
              ))}
            </div>
            {zoekt ? (
              <>
                {uitkomsten.length > 0 && <Kop titel="Zoekresultaten"><span>{uitkomsten.length === 1 ? '1 resultaat' : `${uitkomsten.length} resultaten`}</span></Kop>}
                {categorieen.map(c => {
                  const groep = uitkomsten.filter(u => u.categorie === c.id);
                  return groep.length > 0 && (
                    <section key={c.id} aria-label={c.naam}>
                      <Kop titel={c.naam} />
                      {lijst(groep)}
                      {groep.length > MAX_PER_GROEP && <p className="zoek-meer">Dit zijn de eerste {MAX_PER_GROEP}. Typ verder om gerichter te zoeken.</p>}
                    </section>
                  );
                })}
                {!uitkomsten.length && (
                  <div className="zoek-niets"><IcZoek width={26} height={26} />
                    <p>{lokaal && !lokaal.opgehaald ? 'Je gegevens zijn nog niet geladen. Probeer het zo nog eens.' : 'Niets gevonden. Probeer een andere zoekterm.'}</p></div>
                )}
              </>
            ) : (
              <>
                {recent.length > 0 && (
                  <section aria-label="Recent gezocht">
                    <Kop titel="Recent gezocht"><button type="button" className="zoek-wissen" onClick={() => { zetRecent([]); vel.current?.focus(); }}>Wissen</button></Kop>
                    <div className="zoek-recent">
                      {recent.map(r => <button key={r} type="button" className="zoek-eerder" onClick={() => zetTekst(r)}><span><IcKlok width={17} height={17} /><b>{r}</b></span></button>)}
                    </div>
                  </section>
                )}
                {voorstellen.length > 0
                  ? <section aria-label="Misschien zoek je dit"><Kop titel="Misschien zoek je dit" />{lijst(voorstellen)}</section>
                  : <p className="zoek-meer">Hier staat nog niets om voor te stellen. Typ om te zoeken.</p>}
              </>
            )}
          </div>
        </div>
        <p className="sr-only" role="status">{zoekt ? (uitkomsten.length === 1 ? '1 resultaat' : `${uitkomsten.length} resultaten`) : ''}</p>
      </div>
    </div>
  );
}

function Kop({ titel, children }: { titel: string; children?: ReactNode }) {
  return <div className="zoek-tussenkop"><h3>{titel}</h3>{children}</div>;
}

function Rij({ u, open }: { u: ZoekUitkomst; open: () => void }) {
  const Icoon = ICOON[u.soort];
  return (
    <li>
      <button type="button" className="zoek-rij" onClick={open}>
        <span className={`zoek-tegel ${u.categorie}`} aria-hidden="true"><Icoon width={18} height={18} /></span>
        <span className="zoek-tekst"><b>{u.titel}</b><small>{u.sub}</small></span>
        <IcPijl className="zoek-pijl" width={16} height={16} />
      </button>
    </li>
  );
}

/** De hoogte van het venster: vanzelf (de helft, met uitkomsten hoger als dat nodig is) tot je hem zelf versleept. */
function useHoogte(vel: React.RefObject<HTMLDivElement | null>, zoekt: boolean, sluit: () => void, inhoud: string) {
  const zicht = useZichtbaarScherm();
  const scherm = window.innerHeight;
  const ruimte = (zicht?.hoogte ?? scherm) - 20;   // boven het toetsenbord blijft het venster helemaal in beeld
  const meest = Math.round(Math.min(scherm * MEEST, ruimte)), half = Math.min(Math.round(scherm * HALF), meest), minst = Math.min(MINST_PX, half);
  const klem = (h: number) => Math.min(meest, Math.max(minst, h));
  const [nodig, zetNodig] = useState(0);
  /** Zelf gekozen, als deel van het scherm (zo klopt het nog na draaien). */
  const [eigen, zetEigen] = useState<number | null>(null);
  const [sleep, zetSleep] = useState<number | null>(null);
  const begin = useRef<{ y: number; h: number; t: number; vorigeY: number; vorigeT: number; snelheid: number; los: boolean } | null>(null);
  const gesleept = useRef(false);

  useLayoutEffect(() => {
    const v = vel.current, binnen = v?.querySelector<HTMLElement>('.zoek-binnen'), inh = v?.querySelector<HTMLElement>('.zoek-inhoud');
    if (v && binnen && inh) zetNodig(v.offsetHeight - binnen.clientHeight + inh.offsetHeight);
  }, [vel, inhoud, zoekt]);

  const rust = eigen !== null ? klem(eigen * scherm) : zoekt ? Math.min(meest, Math.max(half, nodig)) : half;
  const hoogte = sleep ?? rust;
  const groot = rust > (half + meest) / 2;

  const omlaag = (e: PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('.zoek-sluit')) return;
    gesleept.current = false;
    // Op het geraakte element zelf, dan blijft een tik daar een tik; een snelle muis is anders al weg voor de eerste beweging.
    (e.target as Element).setPointerCapture?.(e.pointerId);
    begin.current = { y: e.clientY, h: rust, t: e.timeStamp, vorigeY: e.clientY, vorigeT: e.timeStamp, snelheid: 0, los: false };
  };
  const beweeg = (e: PointerEvent<HTMLElement>) => {
    const b = begin.current;
    if (!b) return;
    if (!b.los) {
      if (Math.abs(e.clientY - b.y) < 5) return;
      b.los = true;
      gesleept.current = true;
    }
    const dt = e.timeStamp - b.vorigeT;
    if (dt > 0) { b.snelheid = (e.clientY - b.vorigeY) / dt; b.vorigeY = e.clientY; b.vorigeT = e.timeStamp; }
    zetSleep(Math.min(meest, Math.max(90, b.h - (e.clientY - b.y))));
  };
  const klaar = (e: PointerEvent<HTMLElement>) => {
    const b = begin.current;
    begin.current = null;
    zetSleep(null);
    if (!b?.los || e.type === 'pointercancel') return;
    const dy = e.clientY - b.y, h = b.h - dy;
    // Stond je vinger even stil voor het loslaten, dan was het geen veeg.
    const snel = e.timeStamp - b.vorigeT > 80 ? 0 : b.snelheid;
    if (h < minst - 50 || (snel > .6 && dy > 40)) sluit();
    else zetEigen((snel < -.6 && dy < -20 ? meest : klem(h)) / scherm);
  };

  return {
    stijl: { height: hoogte, ...(sleep !== null ? { transition: 'none' } : {}) },
    laagStijl: zicht ? { top: zicht.top, height: zicht.hoogte, bottom: 'auto' } : undefined,
    toetsenbord: !!zicht?.toetsenbord,
    groot,
    greep: { onPointerDown: omlaag, onPointerMove: beweeg, onPointerUp: klaar, onPointerCancel: klaar },
    /** Tikken op de greep: tussen de helft en driekwart. Het loslaten na slepen is geen tik. */
    wissel: () => { if (gesleept.current) { gesleept.current = false; return; } zetEigen((groot ? half : meest) / scherm); },
    stap: (n: 1 | -1) => zetEigen(klem(rust + n * scherm * .1) / scherm),
  };
}
