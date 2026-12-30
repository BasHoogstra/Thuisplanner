import { useApp, type Scherm } from '../lib/context';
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
  const link = ({ id, label, Icoon }: (typeof ITEMS)[number]) => (
    <a key={id} href={`#/${id}`} className="nav-item" aria-current={actief === id || (id === 'meer' && (actief === 'vakanties' || actief === 'spullen' || actief === 'plannen' || actief === 'notities' || actief === 'instellingen')) ? 'page' : undefined}
      onClick={e => { e.preventDefault(); gaNaar(id); }}>
      <i className="nav-icoon"><Icoon /></i>
      <span className="nav-naam">{label}</span>
    </a>
  );
  return (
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
  );
}
