// De balk bovenaan elk scherm: het logo (terug naar het Overzicht), en rechts het accountmenu. Wie je bent en met welk
// adres staat in dat menu; in de balk zelf staat alleen iets extra's als het ertoe doet (geen verbinding, niet bevestigd).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { geldendeIndeling, INDELINGEN, STIJLEN } from '../lib/uiterlijk';
import { IcAccount, IcHuis, IcPalet, IcPijl, IcSchuiven, IcTandwiel, IcZoek, Logo } from './Iconen';
import { Venster } from './Venster';
import { Foutgrens } from './Foutgrens';
import { WeergaveMenu } from './Weergave';
import { Zoekvenster } from './Zoekvenster';

export function Bovenbalk({ label, status, menu }: {
  /** "Demo", "Testomgeving": staat er altijd. Bèta en productie hebben er geen. */
  label?: string;
  /** Alleen zichtbaar als er iets aan de hand is (Lokaal.tsx). */
  status?: ReactNode;
  /** Bovenaan het accountmenu: wie je bent en de verbinding. */
  menu: ReactNode;
}) {
  const { huishouden, gaNaar, lid, lokaal, scherm, uiterlijk } = useApp();
  const [open, zetOpen] = useState(false);
  const [weergave, zetWeergave] = useState(false);
  const [zoeken, zetZoeken] = useState(false);
  // Ga je met de terugknop naar een ander scherm, dan blijft het zoekvenster daar niet overheen staan.
  useEffect(() => { zetZoeken(false); }, [scherm]);
  const knop = useRef<HTMLButtonElement>(null);
  const ik = lid(huishouden.ik);
  const zoekvenster = zoeken && (
    <Foutgrens plek="Zoeken" omgeving={lokaal?.omgeving ?? 'demo'} sluit={() => zetZoeken(false)}>
      <Zoekvenster sluit={() => zetZoeken(false)} />
    </Foutgrens>
  );
  // Spullen & documenten: de balk uit het goedgekeurde ontwerp (29 december 2026), met zoeken en weergave erin.
  if (scherm === 'spullen') {
    const anderen = huishouden.leden.filter(l => l.heeftAccount && l.id !== huishouden.ik).slice(0, 1);
    return (
      <header className="bovenbalk ontwerp">
        <a href="#/vandaag" className="woordmerk" aria-label="Thuisplanner, naar het Overzicht" onClick={e => { e.preventDefault(); gaNaar('vandaag'); }}>
          <span aria-hidden="true">thuisplanner</span>
          <svg className="woordmerk-dak" width="9" height="6" viewBox="0 0 9 6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 5 3.5-3.5L8 5" /></svg>
        </a>
        {label && <span className="demo-label">{label}</span>}
        <div className="bovenbalk-rechts">
          {status}
          <div className="balk-pil">
            <button type="button" ref={knop} className="account-knop" aria-haspopup="dialog" aria-expanded={open} aria-label="Accountmenu" onClick={() => zetOpen(true)}>
              {[...(ik ? [ik] : []), ...anderen].map(l => <span key={l.id} className="balk-lid" aria-hidden="true">{l.naam[0]}</span>)}
            </button>
            <button type="button" className="balk-knop" aria-haspopup="dialog" aria-expanded={zoeken} aria-label="Zoeken" onClick={() => zetZoeken(true)}><IcZoek width={20} height={20} /></button>
            {uiterlijk && <button type="button" className="balk-knop wit" aria-haspopup="dialog" aria-expanded={weergave} aria-label="Weergave" onClick={() => zetWeergave(true)}><IcSchuiven width={20} height={20} /></button>}
          </div>
        </div>
        {open && <AccountMenu bij={knop.current} sluit={() => zetOpen(false)}>{menu}</AccountMenu>}
        {weergave && <WeergaveMenu sluit={() => zetWeergave(false)} />}
        {zoekvenster}
      </header>
    );
  }
  return (
    <header className="bovenbalk">
      <a href="#/vandaag" className="woordmerk" aria-label="Thuisplanner, naar het Overzicht" onClick={e => { e.preventDefault(); gaNaar('vandaag'); }}>
        <Logo /><span aria-hidden="true">Thuisplanner</span>
      </a>
      {label && <span className="demo-label">{label}</span>}
      <div className="bovenbalk-rechts">
        {status}
        <button type="button" className="zoek-knop" aria-haspopup="dialog" aria-expanded={zoeken} aria-label="Zoeken" onClick={() => zetZoeken(true)}><IcZoek width={20} height={20} /></button>
        <button type="button" ref={knop} className="account-knop" aria-haspopup="dialog" aria-expanded={open} aria-label="Accountmenu" onClick={() => zetOpen(true)}>
          <span className="lid-avatar" style={{ background: ik?.kleur }} aria-hidden="true">{ik?.naam[0] ?? <IcAccount width={18} height={18} />}</span>
        </button>
      </div>
      {open && <AccountMenu bij={knop.current} sluit={() => zetOpen(false)}>{menu}</AccountMenu>}
      {zoekvenster}
    </header>
  );
}

function AccountMenu({ bij, sluit, children }: { bij: HTMLElement | null; sluit: () => void; children: ReactNode }) {
  const { huishouden, gaNaar, lid, uiterlijk, voorkeuren, openInstellingen } = useApp();
  const u = uiterlijk?.uiterlijk;
  const ga = (doe: () => void) => () => { sluit(); doe(); };
  return (
    <Venster titel={lid(huishouden.ik)?.naam ?? 'Account'} sluit={sluit} bij={bij}>
      {children}
      <ul className="menu-lijst">
        {/* Zonder persoonlijke instellingen (VITE_VOORKEUREN uit) zijn die schermen er niet. */}
        {voorkeuren && u && (
          <MenuRij icoon={<IcPalet />} titel="Uiterlijk" doe={ga(() => openInstellingen('uiterlijk'))}
            sub={`${STIJLEN.find(s => s.id === u.stijl)!.naam} · ${INDELINGEN.find(i => i.id === geldendeIndeling(u))!.naam}`} />
        )}
        {voorkeuren && <MenuRij icoon={<IcTandwiel />} titel="Persoonlijke instellingen" doe={ga(() => openInstellingen(''))} />}
        <MenuRij icoon={<IcHuis />} titel="Huishouden en account" sub={huishouden.naam} doe={ga(() => gaNaar('meer'))} />
      </ul>
    </Venster>
  );
}

/** Eén regel in een uitklapmenu: icoon, naam en wat er nu geldt. */
export function MenuRij({ icoon, titel, sub, doe }: { icoon: ReactNode; titel: string; sub?: string; doe: () => void }) {
  return (
    <li>
      <button type="button" className="menu-rij" onClick={doe}>
        <span className="menu-icoon">{icoon}</span>
        <span className="rij-inhoud"><span>{titel}</span>{sub && <small>{sub}</small>}</span>
        <IcPijl className="menu-pijl" />
      </button>
    </li>
  );
}
