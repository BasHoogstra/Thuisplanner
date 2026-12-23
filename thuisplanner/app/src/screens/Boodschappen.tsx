import { useEffect, useState } from 'react';
import { useApp } from '../lib/context';
import { splitsBoodschappen } from '../lib/boodschappen';
import { isBoodschap } from '../lib/vandaag';
import { BoodschapRij } from '../components/Rijen';
import { BoodschappenNotities } from './Notities';
import { IcPijl } from '../components/Iconen';
import { perCategorie } from '../lib/categorie';
import { leesVoorkeur, vakantiesVoorBoodschap, zetVoorkeur } from '../lib/vakantie';
import type { Boodschap } from '../lib/types';
import { NietOpgeslagen, useInvoerRij } from '../components/NietOpgeslagen';

export function Boodschappen() {
  const { staat, voegBoodschappenToe, verwijder, lokaal, vandaag } = useApp();
  // F8: het label alleen voor vakanties waarvoor de boodschap nu nodig is (geen oude koppelingen, §6.2).
  const vak = (b: Boodschap) => vakantiesVoorBoodschap(b.id, staat.koppelingen, staat.vakanties, vandaag);
  const [tekst, zetTekst] = useState('');
  const [toonLater, zetToonLater] = useState(false);
  const alle = staat.items.filter(isBoodschap);
  // Nu te kopen is de gewone lijst; "Later nodig" (bijv. voor een vakantie) staat apart en standaard ingeklapt.
  // Het blijven dezelfde boodschappen: afvinken, aanpassen en verwijderen werken overal gelijk.
  const open = alle.filter(b => !b.afgevinkt && !b.later);
  const later = alle.filter(b => !b.afgevinkt && b.later);
  const klaar = alle.filter(b => b.afgevinkt);
  // De uitleg onderaan is voor wie de lijst nog niet kent: is er eenmaal iets afgevinkt, dan blijft hij bij een volgend
  // bezoek weg op dit toestel (K-5). Hij verdwijnt niet terwijl je kijkt.
  const [kent] = useState(() => leesVoorkeur('boodschappen-bekend') === 'ja');
  const gebruikt = klaar.length > 0;
  useEffect(() => { if (gebruikt) zetVoorkeur('boodschappen-bekend', 'ja'); }, [gebruikt]);

  // Zie ItemVenster: de knop handelt het af, zodat het ook werkt waar formulieren verzenden geblokkeerd is.
  function voegToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const namen = splitsBoodschappen(tekst);
    if (!namen.length) return;
    invoer.bewaar(namen);
    zetTekst('');
  }
  const invoer = useInvoerRij('boodschappen', namen => voegBoodschappenToe(namen));

  return (
    <div className="scherm">
      <header className="kop">
        <h1>Boodschappen</h1>
        <p className="kop-samenvatting">
          {open.length ? `${open.length} ${open.length === 1 ? 'ding' : 'dingen'} nog nodig.` : 'Alles is in huis.'}
        </p>
      </header>
      <form className="snel" onSubmit={voegToe}>
        <label className="sr-only" htmlFor="snel-boodschap">Boodschappen toevoegen</label>
        <input id="snel-boodschap" value={tekst} onChange={e => zetTekst(e.target.value)}
          placeholder="Bijv. kaas, appels" autoComplete="off" maxLength={200} />
        <button className="knop" type="submit" onClick={voegToe}>Toevoegen</button>
      </form>
      <BoodschappenNotities />
      <NietOpgeslagen invoer={invoer} />

      <section aria-labelledby="h-nodig">
        <h2 id="h-nodig" className="sectie-kop">Nu te kopen <span className="teller">{open.length}</span></h2>
        {open.length > 0
          // Per categorie, vanzelf ingedeeld (C1); de volgorde komt uit categorieVolgorde(), later eventueel per winkel.
          ? perCategorie(open).map(({ categorie, items }) => (
            <section key={categorie.sleutel} className="categorie" aria-label={categorie.naam}>
              <h3 className="categorie-kop">{categorie.naam}{items.length > 1 && <> <span className="teller">{items.length}</span></>}</h3>
              <ul className="lijst">{items.map(b => <BoodschapRij key={b.id} b={b} vakanties={vak(b)} />)}</ul>
            </section>
          ))
          : <p className="stil-tekst">Niets meer nodig.</p>}
      </section>

      {later.length > 0 && (
        <section aria-labelledby="h-later" className="later">
          <h2 id="h-later" className="sectie-kop">
            <button type="button" className="link uitklap later-knop" aria-expanded={toonLater} onClick={() => zetToonLater(x => !x)}>
              Later nodig <span className="teller">{later.length}</span> <IcPijl className={'uitklap-pijl' + (toonLater ? ' open' : '')} width={16} height={16} />
            </button>
          </h2>
          {toonLater && (
            <>
              <p className="stil-tekst later-uitleg">Nog niet direct nodig. Met Nu kopen zet je het op de lijst hierboven.</p>
              <ul className="lijst" aria-label="Later nodig">{later.map(b => <BoodschapRij key={b.id} b={b} vakanties={vak(b)} />)}</ul>
            </>
          )}
        </section>
      )}

      {klaar.length > 0 && (
        <section aria-labelledby="h-klaar" className="afgevinkt">
          <div className="blok-kop">
            <h2 id="h-klaar" className="sectie-kop">In het mandje <span className="teller">{klaar.length}</span></h2>
            <button type="button" className="link mandje-leeg" onClick={() => verwijder(klaar.map(b => b.id), 'Mandje leeggemaakt')}>
              Mandje leegmaken
            </button>
          </div>
          <ul className="lijst">{klaar.map(b => <BoodschapRij key={b.id} b={b} vakanties={vak(b)} />)}</ul>
        </section>
      )}
      {!kent && <p className="demo-noot">Tik op het rondje om af te vinken, op de naam om aan te passen of te verwijderen.
        {' '}{lokaal ? 'Wijzigingen verschijnen ook op de andere telefoons. Ze staan vanzelf per categorie; een eigen winkelvolgorde komt later.'
          : 'Ze staan vanzelf per categorie. Demo: synchroniseren tussen telefoons en een eigen winkelvolgorde komen later.'}</p>}
    </div>
  );
}
