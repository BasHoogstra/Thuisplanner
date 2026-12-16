// Evenementen V1 (docs/thuisplanner-evenementen.md): het overzicht en één evenement met zijn afvinklijsten. Gedeeld
// binnen het huishouden. Afvinken is één tik op het rondje, zonder venster; tik op de tekst om een item aan te passen.
// De items zijn geen taken: ze staan niet in het Overzicht of de Agenda (alleen het evenement zelf staat in de Agenda).
import { useRef, useState } from 'react';
import { useApp } from '../lib/context';
import { dagLabel } from '../lib/datum';
import { aftelTekst, deadlineTekst, itemsVan, lijstenVan, telItems, verdeelEvenementen, voortgangEvenement } from '../lib/evenement';
import type { Evenement, EvenementItem, EvenementLijst } from '../lib/types';
import { Vinkje } from '../components/Rijen';
import { SyncLabel } from '../components/Lokaal';
import { IcFeest, IcLinks, IcPijl, IcPlus, IcPunten } from '../components/Iconen';
import { EvenementItemVenster, EvenementVenster, LijstVenster } from '../components/EvenementVensters';
import { Voortgang } from './Vakanties';

export function Evenementen() {
  const { evenement, staat } = useApp();
  const e = evenement ? staat.evenementen.find(x => x.id === evenement) : undefined;
  if (e) return <EvenementPagina key={e.id} e={e} />;
  return <EvenementOverzicht nietGevonden={!!evenement} />;
}

// ---------------------------------------------------------------- Overzicht

function EvenementKaart({ e }: { e: Evenement }) {
  const { staat, vandaag, openEvenement } = useApp();
  const { klaar, totaal } = voortgangEvenement(e, staat.evenementLijsten, staat.evenementItems);
  const regel = `${dagLabel(e.datum, vandaag)} · ${aftelTekst(e.datum, vandaag)}`;
  return (
    <li>
      <button type="button" className="vak-kaart plan-kaart" onClick={() => openEvenement(e.id)}
        aria-label={`${e.naam}, ${regel}${totaal ? `, ${klaar} van ${totaal} klaar` : ''}. Openen`}>
        <span className="vak-kaart-naam">{e.naam}</span>
        <span className="plan-kaart-stand">{regel}</span>
        {totaal > 0 && (
          <span className="plan-voortgang">
            <Voortgang klaar={klaar} totaal={totaal} label="Items klaar" klein />
            <span className="plan-tel">{klaar} van {totaal} klaar</span>
          </span>
        )}
      </button>
    </li>
  );
}

function EvenementOverzicht({ nietGevonden }: { nietGevonden: boolean }) {
  const { staat, gaNaar } = useApp();
  const [nieuw, zetNieuw] = useState(false);
  const [toonArchief, zetToonArchief] = useState(false);
  const { actief, archief } = verdeelEvenementen(staat.evenementen);
  return (
    <div className="scherm evenementen">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => gaNaar('meer')}><IcLinks width={18} height={18} /> Meer</button>
        <div className="kop-regel">
          <h1>Evenementen</h1>
          <button type="button" className="icoonknop vak-plus" aria-label="Nieuw evenement" onClick={() => zetNieuw(true)}><IcPlus /></button>
        </div>
        {staat.evenementen.length > 0 && <p className="kop-samenvatting">Samen iets voorbereiden.</p>}
      </header>
      {nietGevonden && <p className="stil-tekst vak-weg" role="status">Dat evenement bestaat niet (meer).</p>}

      {!staat.evenementen.length ? (
        <section className="rust" aria-label="Nog geen evenementen">
          <p className="rust-titel">Nog geen evenementen.</p>
          <p className="rust-tekst">Een verjaardag, Sinterklaas of een verhuizing? Maak lijsten en vink samen af.</p>
          <button type="button" className="knop vak-eerste" onClick={() => zetNieuw(true)}>Evenement maken</button>
        </section>
      ) : (
        <>
          {actief.length > 0 && <ul className="vak-kaarten plan-kaarten">{actief.map(e => <EvenementKaart key={e.id} e={e} />)}</ul>}
          {archief.length > 0 && (
            <section aria-labelledby="h-ev-archief" className="vak-eerder">
              <h2 id="h-ev-archief" className="sectie-kop">
                <button type="button" className="link uitklap" aria-expanded={toonArchief} onClick={() => zetToonArchief(x => !x)}>
                  Gearchiveerd <span className="teller">{archief.length}</span> <IcPijl className={'uitklap-pijl' + (toonArchief ? ' open' : '')} width={16} height={16} />
                </button>
              </h2>
              {toonArchief && <ul className="vak-kaarten plan-kaarten">{archief.map(e => <EvenementKaart key={e.id} e={e} />)}</ul>}
            </section>
          )}
        </>
      )}
      {nieuw && <EvenementVenster sluit={() => zetNieuw(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Eén evenement

/** Eén item: tik op het rondje = afvinken of heropenen; tik op de tekst = aanpassen. */
export function ItemRij({ i, openen }: { i: EvenementItem; openen: () => void }) {
  const app = useApp();
  const door = i.klaar && i.klaarDoor ? app.lid(i.klaarDoor)?.naam : undefined;
  return (
    <li className={'rij pakitem' + (i.klaar ? ' klaar' : '')}>
      {/* Uit zolang het item synchroniseert (review PR #103): zo kunnen afvinken en heropenen elkaar niet inhalen. */}
      <button type="button" className="vink-knop" role="checkbox" aria-checked={i.klaar} aria-label={i.naam} disabled={!!i.sync}
        onClick={() => app.evenementItemAfvinken(i)}>
        <Vinkje aan={i.klaar} />
      </button>
      <button type="button" className="rij-open" onClick={openen} aria-label={`${i.naam} aanpassen`}>
        <span className="rij-inhoud">
          <span className="rij-titel">{i.naam}</span>
          {(door || i.sync) && <span className="rij-sub">{door && <span className="plek">{door}</span>}{i.sync && <SyncLabel sync={i.sync} />}</span>}
        </span>
      </button>
    </li>
  );
}

/** De regel om een item toe te voegen: Enter, en meteen de volgende typen. */
export function ItemInvoer({ l }: { l: EvenementLijst }) {
  const app = useApp();
  const [naam, toonNaam] = useState('');
  const inVeld = useRef('');
  const zetNaam = (n: string) => { inVeld.current = n; toonNaam(n); };
  // Niet opgeslagen terwijl je al iets anders typte: die items staan apart, zodat er niets verloren gaat (review PR #127).
  const [mislukt, zetMislukt] = useState<string[]>([]);
  const veld = useRef<HTMLInputElement>(null);
  const id = `ev-item-${l.id}`;
  function voegToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const n = naam.trim().replace(/\s+/g, ' ');
    if (!n) return;
    zetNaam('');
    veld.current?.focus();
    void bewaar(n);
  }
  /** Het veld is meteen leeg voor het volgende item; mislukt het opslaan, dan komt je tekst terug (review PR #103). */
  async function bewaar(n: string) {
    if (await app.evenementItemToevoegen(l, n) === 'ok') return;
    if (!inVeld.current) zetNaam(n);
    else zetMislukt(m => [...m, n]);
  }
  function opnieuw() {
    zetMislukt([]);
    for (const n of mislukt) void bewaar(n);
  }
  return (
    <>
    <form className="snel vak-snel" onSubmit={voegToe}>
      <label className="sr-only" htmlFor={id}>Item toevoegen aan {l.naam}</label>
      <input id={id} ref={veld} value={naam} onChange={e => zetNaam(e.target.value)} placeholder="Item toevoegen…" autoComplete="off" maxLength={200} />
      <button className="knop" type="submit" onClick={voegToe} aria-label={`Toevoegen aan ${l.naam}`}><IcPlus width={20} height={20} /></button>
    </form>
    {mislukt.length > 0 && (
      <div className="notitie-dubbel" role="alert">
        <p>Niet opgeslagen: {mislukt.join(', ')}</p>
        <button type="button" className="knop klein" onClick={opnieuw}>Opnieuw proberen</button>
        <button type="button" className="knop klein stil" onClick={() => zetMislukt([])}>Niet toevoegen</button>
      </div>
    )}
    </>
  );
}

function Lijst({ l, actief, openItem, aanpassen }: { l: EvenementLijst; actief: boolean; openItem: (i: EvenementItem) => void; aanpassen: () => void }) {
  const { staat, vandaag } = useApp();
  const items = itemsVan(staat.evenementItems, l.id);
  const t = telItems(items);
  const deadline = deadlineTekst(l, t, vandaag);
  return (
    <section className="ev-lijst" aria-labelledby={`h-evl-${l.id}`}>
      <div className="ev-lijst-kop">
        <h2 id={`h-evl-${l.id}`}>{l.naam}</h2>
        {t.totaal > 0 && <span className="ev-lijst-tel">{t.klaar} van {t.totaal}</span>}
      </div>
      {deadline && <p className={'ev-deadline' + (deadline.teLaat ? ' te-laat' : '')}>{deadline.tekst}{deadline.teLaat ? ' · nog niet af' : ''}</p>}
      {t.totaal > 0 && <Voortgang klaar={t.klaar} totaal={t.totaal} label={`${l.naam}: items klaar`} klein />}
      {items.length > 0 && <ul className="lijst vak-lijst" aria-label={l.naam}>{items.map(i => <ItemRij key={i.id} i={i} openen={() => openItem(i)} />)}</ul>}
      {!items.length && <p className="stil-tekst vak-leeg">Nog niets op deze lijst.</p>}
      {actief && <ItemInvoer l={l} />}
      {actief && <button type="button" className="tekstknop plan-onderdeel-aanpassen" onClick={aanpassen}>Lijst aanpassen</button>}
    </section>
  );
}

function EvenementPagina({ e }: { e: Evenement }) {
  const app = useApp();
  const { staat, vandaag, openEvenement } = app;
  const [aanpassen, zetAanpassen] = useState(false);
  const [nieuweLijst, zetNieuweLijst] = useState(false);
  const [lijstWijzig, zetLijstWijzig] = useState<string | null>(null);
  const [itemWijzig, zetItemWijzig] = useState<string | null>(null);
  const lijsten = lijstenVan(staat.evenementLijsten, e.id);
  const { klaar, totaal } = voortgangEvenement(e, staat.evenementLijsten, staat.evenementItems);
  const actief = !e.gearchiveerdOp;
  const teWijzigenLijst = lijstWijzig ? lijsten.find(l => l.id === lijstWijzig) : undefined;
  const teWijzigenItem = itemWijzig ? staat.evenementItems.find(i => i.id === itemWijzig) : undefined;

  return (
    <div className="scherm evenement">
      <div className="vak-navigatie">
        <button type="button" className="terug-link" onClick={() => openEvenement(null)}><IcLinks width={18} height={18} /> Evenementen</button>
        <button type="button" className="icoonknop" aria-label={`${e.naam} aanpassen`} onClick={() => zetAanpassen(true)}><IcPunten /></button>
      </div>
      <header className="plan-kop">
        <h1>{e.naam}</h1>
        <p className="rij-sub plan-sub">
          <span className="plan-stand">{dagLabel(e.datum, vandaag)}</span>
          <span className="plek">{aftelTekst(e.datum, vandaag)}</span>
        </p>
        {e.omschrijving && <p className="plan-omschrijving">{e.omschrijving}</p>}
        {totaal > 0 && (
          <div className="plan-voortgang">
            <Voortgang klaar={klaar} totaal={totaal} label="Alles samen klaar" />
            <span className="plan-tel">{klaar} van {totaal} klaar</span>
          </div>
        )}
      </header>

      {!actief && (
        <section className="ev-archief" aria-label="Gearchiveerd">
          <p>Dit evenement is gearchiveerd.</p>
          <button type="button" className="knop" onClick={() => app.evenementArchiveren(e, false)}>Weer actief maken</button>
        </section>
      )}

      {!lijsten.length && <p className="stil-tekst vak-leeg">Nog geen lijsten. Maak er een per onderwerp, bijvoorbeeld boodschappen of spullen meenemen.</p>}
      {lijsten.map(l => (
        <Lijst key={l.id} l={l} actief={actief} openItem={i => zetItemWijzig(i.id)} aanpassen={() => zetLijstWijzig(l.id)} />
      ))}

      {actief && <button type="button" className="tekstknop plan-onderdeel-nieuw" onClick={() => zetNieuweLijst(true)}><IcPlus width={16} height={16} /> Lijst toevoegen</button>}
      {aanpassen && <EvenementVenster bestaand={e} sluit={() => zetAanpassen(false)} />}
      {nieuweLijst && <LijstVenster evenementId={e.id} sluit={() => zetNieuweLijst(false)} />}
      {teWijzigenLijst && <LijstVenster evenementId={e.id} bestaand={teWijzigenLijst} sluit={() => zetLijstWijzig(null)} />}
      {teWijzigenItem && <EvenementItemVenster item={teWijzigenItem} sluit={() => zetItemWijzig(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Ingang in Meer

/** Voor Meer: één rij naar Evenementen (geen extra hoofdtab). */
export function EvenementenRij() {
  const { staat, openEvenement } = useApp();
  const { actief } = verdeelEvenementen(staat.evenementen);
  const sub = !actief.length ? 'Samen iets voorbereiden'
    : actief.length === 1 ? actief[0].naam : `${actief[0].naam} en nog ${actief.length - 1}`;
  return (
    <section aria-label="Evenementen" className="blok meer-vakanties">
      <ul className="lijst">
        <li className="rij">
          <button type="button" className="rij-knop" onClick={() => openEvenement(null)} aria-label={`Evenementen: ${sub}`}>
            <span className="lid-avatar vak-icoon" aria-hidden="true"><IcFeest width={20} height={20} /></span>
            <span className="rij-inhoud">
              <span className="rij-titel">Evenementen</span>
              <span className="rij-sub"><span className="plek">{sub}</span></span>
            </span>
            <IcPijl className="rij-pijl" />
          </button>
        </li>
      </ul>
    </section>
  );
}
