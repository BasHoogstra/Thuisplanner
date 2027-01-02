// De snelacties van de + (Plus Designlab, variant B): de tegels, en het scherm waarop ieder zijn eigen tegels kiest.
import { useState } from 'react';
import { SNELACTIES, type SnelactieId } from '../lib/plus';
import { IcAgenda, IcDocument, IcDoos, IcKoffer, IcNavBoodschappen, IcTaak, IcTaart } from './Iconen';

const ICOON: Record<SnelactieId, typeof IcAgenda> = {
  boodschappen: IcNavBoodschappen, agenda: IcAgenda, taken: IcTaak, spullen: IcDoos, documenten: IcDocument, verjaardagen: IcTaart, vakantie: IcKoffer,
};

export function SnelactieTegels({ acties, kies, aanpassen }: { acties: SnelactieId[]; kies: (id: SnelactieId) => void; aanpassen: () => void }) {
  return (
    <section aria-label="Mijn snelacties">
      <div className="plus-tussenkop"><h3>Mijn snelacties</h3><button type="button" className="plus-link" onClick={aanpassen}>Aanpassen</button></div>
      {acties.length > 0 && (
        <div className="plus-tegels">
          {SNELACTIES.filter(a => acties.includes(a.id)).map(a => {
            const Icoon = ICOON[a.id];
            return <button key={a.id} type="button" className="plus-tegel" onClick={() => kies(a.id)}><Icoon width={22} height={22} /><span>{a.naam}</span></button>;
          })}
        </div>
      )}
    </section>
  );
}

export function SnelactiesKiezen({ gekozen, mogelijk, bewaar, vergeet }: {
  gekozen: SnelactieId[]; mogelijk: SnelactieId[]; bewaar: (lijst: SnelactieId[]) => void;
  /** Alleen als er iets onthouden is: wat iemand eerder koos, wissen. */
  vergeet?: () => void;
}) {
  const [lijst, zetLijst] = useState(gekozen);
  return (
    <>
      <div className="plus-rest">
        <p className="plus-uitleg">Persoonlijk voor jou, op dit toestel. Kies wat je snel wilt kunnen toevoegen.</p>
        <div className="plus-keuzelijst" role="group" aria-label="Snelacties">
          {SNELACTIES.filter(a => mogelijk.includes(a.id)).map(a => {
            const Icoon = ICOON[a.id];
            return (
              <label key={a.id} className="plus-keuzerij">
                <Icoon width={20} height={20} /><span>{a.naam}</span>
                <input type="checkbox" checked={lijst.includes(a.id)} onChange={e => zetLijst(l => (e.target.checked ? [...l, a.id] : l.filter(x => x !== a.id)))} />
              </label>
            );
          })}
        </div>
        {vergeet && (
          <p className="plus-uitleg">Thuisplanner onthoudt wat je bij twijfel koos.{' '}
            <button type="button" className="plus-link" onClick={vergeet}>Eerdere keuzes vergeten</button></p>
        )}
      </div>
      <button type="button" className="plus-verstuur" onClick={() => bewaar(lijst)}>Opslaan</button>
    </>
  );
}
