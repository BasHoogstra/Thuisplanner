// De balk bovenaan elk scherm: het logo (terug naar het Overzicht), en rechts het accountmenu. Wie je bent en met welk
// adres staat in dat menu; in de balk zelf staat alleen iets extra's als het ertoe doet (geen verbinding, niet bevestigd).
import { useRef, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { geldendeIndeling, INDELINGEN, STIJLEN } from '../lib/uiterlijk';
import { IcAccount, IcHuis, IcPalet, IcPijl, IcTandwiel, Logo } from './Iconen';
import { Venster } from './Venster';

export function Bovenbalk({ label, status, menu }: {
  /** "Demo", "Testomgeving": staat er altijd. Bèta en productie hebben er geen. */
  label?: string;
  /** Alleen zichtbaar als er iets aan de hand is (Lokaal.tsx). */
  status?: ReactNode;
  /** Bovenaan het accountmenu: wie je bent en de verbinding. */
  menu: ReactNode;
}) {
  const { huishouden, gaNaar, lid } = useApp();
  const [open, zetOpen] = useState(false);
  const knop = useRef<HTMLButtonElement>(null);
  const ik = lid(huishouden.ik);
  return (
    <header className="bovenbalk">
      <a href="#/vandaag" className="woordmerk" aria-label="Thuisplanner, naar het Overzicht" onClick={e => { e.preventDefault(); gaNaar('vandaag'); }}>
        <Logo /><span aria-hidden="true">Thuisplanner</span>
      </a>
      {label && <span className="demo-label">{label}</span>}
      <div className="bovenbalk-rechts">
        {status}
        <button type="button" ref={knop} className="account-knop" aria-haspopup="dialog" aria-expanded={open} aria-label="Accountmenu" onClick={() => zetOpen(true)}>
          <span className="lid-avatar" style={{ background: ik?.kleur }} aria-hidden="true">{ik?.naam[0] ?? <IcAccount width={18} height={18} />}</span>
        </button>
      </div>
      {open && <AccountMenu bij={knop.current} sluit={() => zetOpen(false)}>{menu}</AccountMenu>}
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
