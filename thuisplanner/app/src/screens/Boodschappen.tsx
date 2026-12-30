import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { splitsBoodschappen } from '../lib/boodschappen';
import { isBoodschap } from '../lib/vandaag';
import { BoodschapRij } from '../components/Rijen';
import { BoodschappenNotities } from './Notities';
import { MenuRij } from '../components/Bovenbalk';
import { IcKlok, IcPijl, IcPlus, IcPotlood, IcPrullenbak, IcBoodschappen, IcVink } from '../components/Iconen';
import { Venster } from '../components/Venster';
import { perCategorie } from '../lib/categorie';
import { leesVoorkeur, vakantiesVoorBoodschap, zetVoorkeur } from '../lib/vakantie';
import type { Boodschap } from '../lib/types';
import { NietOpgeslagen, useInvoerRij } from '../components/NietOpgeslagen';

// Hoe je de lijst ziet; een keuze voor dit toestel (de een loopt met de telefoon door de winkel, de ander plant thuis).
type Weergave = 'categorie' | 'lijst' | 'winkel';
const WEERGAVEN: { id: Weergave; label: string; sub: string }[] = [
  { id: 'categorie', label: 'Per categorie', sub: 'Ongeveer zoals de winkel is ingedeeld' },
  { id: 'lijst', label: 'Van A tot Z', sub: 'Eén lijst op alfabet' },
  { id: 'winkel', label: 'Winkelmodus', sub: 'Grote regels, alleen afvinken' },
];
const leesWeergave = (): Weergave => WEERGAVEN.find(w => w.id === leesVoorkeur('boodschappen-weergave'))?.id ?? 'categorie';

export function Boodschappen() {
  const { staat, voegBoodschappenToe, verwijder, lokaal, vandaag } = useApp();
  // F8: het label alleen voor vakanties waarvoor de boodschap nu nodig is (geen oude koppelingen, §6.2).
  const vak = (b: Boodschap) => vakantiesVoorBoodschap(b.id, staat.koppelingen, staat.vakanties, vandaag);
  const [tekst, zetTekst] = useState('');
  // Nu te kopen en Later nodig zijn twee lijsten naast elkaar. Je ziet er één, en wat je toevoegt komt op die lijst. Het
  // blijven dezelfde boodschappen: afvinken, aanpassen en verwijderen werken overal gelijk.
  const [opLater, zetOpLater] = useState(false);
  const [weergave, zetWeergave] = useState<Weergave>(leesWeergave);
  const [kiest, zetKiest] = useState<HTMLElement | null>(null);
  const [menu, zetMenu] = useState<{ b: Boodschap; bij: HTMLElement } | null>(null);
  const alle = staat.items.filter(isBoodschap);
  const open = alle.filter(b => !b.afgevinkt && !b.later);
  const later = alle.filter(b => !b.afgevinkt && b.later);
  const klaar = alle.filter(b => b.afgevinkt);
  const nu = WEERGAVEN.find(w => w.id === weergave)!;
  const winkel = weergave === 'winkel' && !opLater;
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
    (opLater ? invoerLater : invoer).bewaar(namen);
    zetTekst('');
  }
  // Twee rijen: mislukt het opslaan, dan gaat opnieuw proberen naar dezelfde lijst als toen.
  const invoer = useInvoerRij('boodschappen', namen => voegBoodschappenToe(namen));
  const invoerLater = useInvoerRij('boodschappen-later', namen => voegBoodschappenToe(namen, undefined, true));
  const kies = (w: Weergave) => { zetWeergave(w); zetVoorkeur('boodschappen-weergave', w); zetKiest(null); };
  const rij = (b: Boodschap) => <BoodschapRij key={b.id} b={b} vakanties={vak(b)} meer={winkel ? undefined : bij => zetMenu({ b, bij })} />;

  return (
    <div className={'scherm boodschappen' + (winkel ? ' winkelmodus' : '')}>
      <header className="kop">
        <h1>Boodschappen</h1>
        <div className="boodschap-onder">
          <p className="kop-samenvatting">
            {open.length ? `${open.length} ${open.length === 1 ? 'ding' : 'dingen'} nog nodig.` : 'Alles is in huis.'}
          </p>
          {!opLater && (
            <button type="button" className="weergave-knop" aria-haspopup="dialog" aria-label={`Weergave: ${nu.label}`} onClick={e => zetKiest(e.currentTarget)}>
              {nu.label} <IcPijl className="weergave-pijl" width={16} height={16} />
            </button>
          )}
        </div>
      </header>
      {winkel && (open.length > 0 || klaar.length > 0) && (
        <div className="winkel-stand">
          <span className="voortgang" aria-hidden="true"><span className="voortgang-balk" style={{ width: `${(100 * klaar.length) / (open.length + klaar.length)}%` }} /></span>
          <span>{klaar.length} van {open.length + klaar.length} in het mandje</span>
        </div>
      )}
      <div className="segment twee boodschap-lijsten" role="group" aria-label="Welke lijst">
        <button type="button" className={'segment-knop' + (opLater ? '' : ' aan')} aria-pressed={!opLater} onClick={() => zetOpLater(false)}>
          Nu te kopen <span className="teller">{open.length}</span>
        </button>
        <button type="button" className={'segment-knop' + (opLater ? ' aan' : '')} aria-pressed={opLater} onClick={() => zetOpLater(true)}>
          Later nodig <span className="teller">{later.length}</span>
        </button>
      </div>
      {!winkel && (
        <form className="snel boodschap-snel" onSubmit={voegToe}>
          <label className="sr-only" htmlFor="snel-boodschap">{opLater ? 'Boodschappen voor later toevoegen' : 'Boodschappen toevoegen'}</label>
          <input id="snel-boodschap" value={tekst} onChange={e => zetTekst(e.target.value)}
            placeholder={opLater ? 'Voor later, bijv. zonnebrand' : 'Bijv. kaas, appels'} autoComplete="off" maxLength={200} />
          <button className="knop" type="submit" onClick={voegToe} aria-label="Toevoegen"><IcPlus width={20} height={20} /></button>
        </form>
      )}
      <BoodschappenNotities />
      <NietOpgeslagen invoer={invoer} />
      <NietOpgeslagen invoer={invoerLater} />

      {opLater ? (
        <section aria-labelledby="h-later" className="later">
          <h2 id="h-later" className="sr-only">Later nodig {later.length}</h2>
          {later.length > 0 ? (
            <>
              <p className="stil-tekst later-uitleg">Nog niet direct nodig. Met Nu kopen zet je het op de lijst voor de winkel.</p>
              <ul className="lijst" aria-label="Later nodig">{later.map(rij)}</ul>
            </>
          ) : <Leeg icoon={<IcKlok width={26} height={26} />} titel="Niets voor later" tekst="Zet hier wat je pas later nodig hebt, bijvoorbeeld voor een vakantie." />}
        </section>
      ) : (
        <section aria-labelledby="h-nodig">
          <h2 id="h-nodig" className="sr-only">Nu te kopen {open.length}</h2>
          {!open.length ? <Leeg icoon={<IcBoodschappen width={26} height={26} />} titel="Niets meer nodig" tekst="Schiet je iets te binnen? Typ het hierboven." />
            : weergave === 'lijst'
              ? <ul className="lijst" aria-label="Van A tot Z">{[...open].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')).map(rij)}</ul>
              // Per categorie, vanzelf ingedeeld (C1); de volgorde komt uit categorieVolgorde(), later eventueel per winkel.
              : perCategorie(open).map(({ categorie, items }) => (
                <section key={categorie.sleutel} className="categorie" aria-label={categorie.naam}>
                  <h3 className="categorie-kop">{categorie.naam}{items.length > 1 && <> <span className="teller">{items.length}</span></>}</h3>
                  <ul className="lijst">{items.map(rij)}</ul>
                </section>
              ))}
        </section>
      )}

      {!opLater && klaar.length > 0 && (
        <section aria-labelledby="h-klaar" className="afgevinkt">
          <div className="blok-kop">
            <h2 id="h-klaar" className="sectie-kop">In het mandje <span className="teller">{klaar.length}</span></h2>
            <button type="button" className="link mandje-leeg" onClick={() => verwijder(klaar.map(b => b.id), 'Mandje leeggemaakt')}>
              Mandje leegmaken
            </button>
          </div>
          <ul className="lijst">{klaar.map(rij)}</ul>
        </section>
      )}
      {!kent && !winkel && <p className="demo-noot">Tik op het rondje om af te vinken, op de naam om aan te passen of te verwijderen.
        {' '}{lokaal ? 'Wijzigingen verschijnen ook op de andere telefoons. Ze staan vanzelf per categorie; een eigen winkelvolgorde komt later.'
          : 'Ze staan vanzelf per categorie. Demo: synchroniseren tussen telefoons en een eigen winkelvolgorde komen later.'}</p>}

      {kiest && (
        <Venster titel="Weergave" sluit={() => zetKiest(null)} bij={kiest}>
          <ul className="lijst">
            {WEERGAVEN.map(w => (
              <li key={w.id} className="rij">
                <button type="button" className="rij-knop weergave-keuze" aria-pressed={w.id === weergave} onClick={() => kies(w.id)}>
                  <span className="rij-inhoud"><span className="rij-titel">{w.label}</span><span className="rij-sub">{w.sub}</span></span>
                  {w.id === weergave && <IcVink className="weergave-gekozen" />}
                </button>
              </li>
            ))}
          </ul>
        </Venster>
      )}
      {menu && <BoodschapMenu b={menu.b} bij={menu.bij} sluit={() => zetMenu(null)} />}
    </div>
  );
}

function Leeg({ icoon, titel, tekst }: { icoon: ReactNode; titel: string; tekst: string }) {
  return (
    <div className="boodschap-leeg">
      <span className="rust-cirkel" aria-hidden="true">{icoon}</span>
      <p className="rust-titel">{titel}</p>
      <p className="rust-tekst">{tekst}</p>
    </div>
  );
}

/** Het snelmenu van één boodschap: wat je het vaakst doet, zonder eerst het venster te openen. */
function BoodschapMenu({ b, bij, sluit }: { b: Boodschap; bij: HTMLElement; sluit: () => void }) {
  const { boodschapLater, openItem, verwijder } = useApp();
  const doe = (f: () => void) => () => { sluit(); f(); };
  return (
    <Venster titel={b.naam} sluit={sluit} bij={bij}>
      <ul className="menu-lijst">
        {!b.afgevinkt && (b.later
          ? <MenuRij icoon={<IcBoodschappen />} titel="Nu kopen" sub="Naar de lijst voor de winkel" doe={doe(() => boodschapLater(b, false))} />
          : <MenuRij icoon={<IcKlok />} titel="Later nodig" sub="Van de winkellijst af, wel bewaard" doe={doe(() => boodschapLater(b, true))} />)}
        <MenuRij icoon={<IcPotlood />} titel="Naam aanpassen" doe={doe(() => openItem(b.id))} />
        <MenuRij icoon={<IcPrullenbak />} titel="Verwijderen" doe={doe(() => verwijder([b.id], `${b.naam} verwijderd`))} />
      </ul>
    </Venster>
  );
}
