import { useEffect, useState } from 'react';
import { useApp, type Scherm } from '../lib/context';
import { SnelMenu } from '../screens/MeerTegels';
import { IcAgenda, IcBoodschappen, IcHuis, IcMeer, IcPlus, Logo } from './Iconen';

const ITEMS: { id: Scherm; label: string; Icoon: typeof IcHuis }[] = [
  { id: 'vandaag', label: 'Overzicht', Icoon: IcHuis },   // besluit 19: het startscherm heet Overzicht
  { id: 'agenda', label: 'Agenda', Icoon: IcAgenda },
  { id: 'boodschappen', label: 'Boodschappen', Icoon: IcBoodschappen },
  { id: 'meer', label: 'Meer', Icoon: IcMeer },
];

/**
 * Mobiel: een tabbalk onderaan met de toevoegknop in het midden; hoe die eruitziet, hangt van de stijl af (--nav-* en --plus-*).
 * Desktop: dezelfde vier bestemmingen als zijbalk, met de toevoegknop bovenaan.
 */
export function Navigatie({ actief }: { actief: Scherm }) {
  const { gaNaar, openToevoegen, huishouden } = useApp();
  const [menu, zetMenu] = useState<HTMLElement | null>(null);
  // Wissel je van scherm, ook met de terugknop, dan gaat het menu dicht.
  useEffect(() => { zetMenu(null); }, [actief]);
  // Op de telefoon opent Meer eerst het snelmenu; op het scherm Meer zelf en op een groot scherm gaat de knop er gewoon heen.
  const metMenu = (id: Scherm) => id === 'meer' && actief !== 'meer' && !!window.matchMedia?.('(max-width: 959px)').matches;
  const link = ({ id, label, Icoon }: (typeof ITEMS)[number]) => (
    <a key={id} href={`#/${id}`} className="nav-item" aria-current={actief === id || (id === 'meer' && (actief === 'vakanties' || actief === 'spullen' || actief === 'plannen' || actief === 'notities' || actief === 'instellingen')) ? 'page' : undefined}
      aria-haspopup={id === 'meer' ? 'dialog' : undefined} aria-expanded={id === 'meer' ? !!menu : undefined}
      onClick={e => { e.preventDefault(); if (metMenu(id)) zetMenu(e.currentTarget); else gaNaar(id); }}>
      <i className="nav-icoon"><Icoon /></i>
      <span className="nav-naam">{label}</span>
    </a>
  );
  return (
    <>
    <nav className="nav" aria-label="Hoofdnavigatie">
      <div className="nav-merk" aria-hidden="true">
        <Logo />
        <span className="merk-naam">Thuisplanner<small>{huishouden.naam}</small></span>
      </div>
      <button className="nav-plus" onClick={() => openToevoegen()} aria-label="Toevoegen">
        <IcPlus />
        <span className="nav-plus-tekst">Toevoegen</span>
      </button>
      <div className="nav-lijst">
        {link(ITEMS[0])}
        {link(ITEMS[1])}
        {link(ITEMS[2])}
        {link(ITEMS[3])}
      </div>
    </nav>
    {menu && <SnelMenu bij={menu} sluit={() => zetMenu(null)} />}
    </>
  );
}
