// Mijn spullen & Documenten (docs/thuisplanner-spullen-documenten.md §4 en §5): één rij onder Meer, met binnenin de
// tabbladen Spullen en Documenten. Dezelfde gegevens, twee weergaven: een document is één rij en verschijnt bij elk spul
// waaraan het gekoppeld is. Rustig: een lijst, één zoekveld, en het dossier pas na een tik.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import {
  GARANTIE_DAGEN, SOORT_NAAM, VELD_NAAM, WETTELIJKE_UITLEG, datumMetJaar, documentenVan, garantieStand, garantieTekst, inPrullenbak, magZichtbaarheidWisselen, perRuimte, ruimteSleutel, spullenVan,
  terugzettenTot, veldStatus, veldWaarde, zoekDocumenten, zoekSpullen,
} from '../lib/spullen/logica';
import { useSpullen, type SpullenContext } from '../lib/spullen/opslag';
import type { Document, Spul, SpulVeld } from '../lib/spullen/types';
import { IcBel, IcDocument, IcDoos, IcHuis, IcLinks, IcMap, IcOmlaag, IcPijl, IcPlus, IcSchuiven, IcSluit, IcSpullen, IcTerug, IcVink, IcZoek } from '../components/Iconen';
import { DocumentVenster, KoppelVenster, SpulVenster } from '../components/SpullenVensters';
import { Venster } from '../components/Venster';
import { MeerTegel } from '../components/MeerTegel';
import { TaakRij } from '../components/Rijen';
import { nieuwId } from '../lib/store';
import { isTaak } from '../lib/vandaag';
import type { Taak } from '../lib/types';
import { TAKEN_ALLEEN_GEDEELD } from '../lib/vraag/spullen';
import { NietOpgeslagen, useInvoerRij } from '../components/NietOpgeslagen';

export function Spullen() {
  const sp = useSpullen();
  const { spullenPad, openSpullen, gaNaar } = useApp();
  if (!sp) {
    return (
      <div className="scherm">
        <header className="kop"><button type="button" className="terug-link" onClick={() => gaNaar('meer')}><IcLinks width={18} height={18} /> Meer</button></header>
        <p className="stil-tekst" role="status">Spullen &amp; documenten is in deze versie nog niet beschikbaar.</p>
      </div>
    );
  }
  const [soort, id] = spullenPad.split('/');
  if (soort === 'spul' && id) return <SpulPagina key={id} sp={sp} id={decodeURIComponent(id)} />;
  if (soort === 'document' && id) return <DocumentPagina key={id} sp={sp} id={decodeURIComponent(id)} />;
  return <Overzicht sp={sp} tab={soort === 'documenten' ? 'documenten' : 'spullen'} kiesTab={t => openSpullen(t === 'documenten' ? 'documenten' : '')} />;
}

/** De tegel in Meer. Zonder opslag (de lokale modus, nog niet gebouwd) toont Meer niets van spullen. */
export function SpullenTegel() {
  const sp = useSpullen();
  const { openSpullen } = useApp();
  if (!sp) return null;
  const n = sp.gegevens.spullen.filter(s => !s.verwijderdOp).length;
  const d = sp.gegevens.documenten.filter(x => !x.verwijderdOp).length;
  const sub = n || d ? `${n} ${n === 1 ? 'spul' : 'spullen'} · ${d} ${d === 1 ? 'document' : 'documenten'}` : 'Aankopen, bonnen en garanties';
  return <MeerTegel icoon={<IcMap />} vlak="d" titel="Spullen & documenten" sub={sub} doe={() => openSpullen('')} />;
}

function DemoNoot({ sp }: { sp: SpullenContext }) {
  if (sp.soort !== 'demo') return null;
  return <p className="sp-noot"><span className="demo-label">Demo</span> Voorbeeldgegevens. Er wordt niets echt bewaard, ook geen bestanden.</p>;
}

// ---------------------------------------------------------------- Overzicht met de twee tabbladen

type Volgorde = 'ruimte' | 'naam' | 'garantie';
const VOLGORDE_NAAM: Record<Volgorde, string> = { ruimte: 'Per ruimte', naam: 'Op naam', garantie: 'Op garantie' };

function Overzicht({ sp, tab, kiesTab }: { sp: SpullenContext; tab: 'spullen' | 'documenten'; kiesTab: (t: 'spullen' | 'documenten') => void }) {
  const { gaNaar, openSpullen, vandaag } = useApp();
  const [zoek, zetZoek] = useState('');
  const [nieuwSpul, zetNieuwSpul] = useState(false);
  const [toonPrullenbak, zetToonPrullenbak] = useState(false);
  const [bijnaAan, zetBijnaAan] = useState(false);
  const [ruimteKeuze, zetRuimteKeuze] = useState<string | null>(null);
  const [volgorde, zetVolgorde] = useState<Volgorde>(sp.ruimtes ? 'ruimte' : 'naam');
  const bestand = useRef<HTMLInputElement>(null);
  const g = sp.gegevens;
  const alle = zoekSpullen(g.spullen, '');
  const ruimtes = sp.ruimtes ? perRuimte(alle) : [];
  // Verdwijnt de gekozen ruimte (verplaatst of verwijderd), dan staat alles er weer.
  const ruimte = ruimtes.some(r => r.sleutel === ruimteKeuze) ? ruimteKeuze : null;
  const bijna = alle.filter(s => garantieStand(s, vandaag).soort === 'bijna').length;
  const alleenBijna = bijnaAan && bijna > 0;
  const totDatum = (s: Spul) => { const x = garantieStand(s, vandaag); return x.soort === 'bijna' || x.soort === 'later' ? x.tot : '9999'; };
  const opNaam = (a: Spul, b: Spul) => a.naam.localeCompare(b.naam, 'nl');
  const spullen = zoekSpullen(g.spullen, zoek)
    .filter(s => (ruimte === null || ruimteSleutel(s) === ruimte) && (!alleenBijna || garantieStand(s, vandaag).soort === 'bijna'))
    .sort((a, b) => (volgorde === 'garantie' ? totDatum(a).localeCompare(totDatum(b)) : 0) || opNaam(a, b));
  const groepen = volgorde === 'ruimte' ? perRuimte(spullen) : [{ sleutel: 'alles', naam: '', spullen }];
  const documenten = zoekDocumenten(g, zoek);
  const nu = new Date();
  const prullenbak = [
    ...g.spullen.filter(s => inPrullenbak(s, nu)).map(s => ({ id: s.id, naam: s.naam, op: s.verwijderdOp!, terug: () => sp.spulTerugzetten(s.id) })),
    ...g.documenten.filter(d => inPrullenbak(d, nu)).map(d => ({ id: d.id, naam: d.titel, op: d.verwijderdOp!, terug: () => sp.documentTerugzetten(d.id) })),
  ];
  return (
    <div className="scherm spullen ontwerp">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => gaNaar('meer')}><IcTerug width={16} height={16} /> Meer</button>
        <div className="kop-regel">
          <h1>Spullen &amp; documenten</h1>
          <button type="button" className="sp-nieuwknop" aria-label={tab === 'spullen' ? 'Nieuw spul toevoegen' : 'Nieuw document toevoegen'}
            onClick={() => (tab === 'spullen' ? zetNieuwSpul(true) : bestand.current?.click())}><IcPlus width={18} height={18} strokeWidth={1.8} /> Nieuw</button>
        </div>
      </header>
      <DemoNoot sp={sp} />

      <div className="vak-tabs twee" role="tablist" aria-label="Weergave">
        {(['spullen', 'documenten'] as const).map(t => (
          <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`paneel-${t}`}
            className={'vak-tab' + (tab === t ? ' aan' : '')} onClick={() => kiesTab(t)}>
            {t === 'spullen' ? <IcSpullen width={18} height={18} /> : <IcDocument width={18} height={18} />}{t === 'spullen' ? 'Spullen' : 'Documenten'}</button>
        ))}
      </div>

      <label className="sp-zoek">
        <span className="sr-only">Zoeken</span>
        <IcZoek width={17} height={17} />
        <input type="search" value={zoek} onChange={e => zetZoek(e.target.value)}
          placeholder={tab === 'documenten' ? 'Zoek op titel, soort of spul' : sp.ruimtes ? 'Zoek op spul, merk of ruimte' : 'Zoek op spul, merk of winkel'}
          autoComplete="off" enterKeyHint="search" />
      </label>

      {tab === 'spullen' && bijna > 0 && (
        <button type="button" className="sp-melding" aria-pressed={alleenBijna} onClick={() => zetBijnaAan(x => !x)}>
          <span className="sp-melding-icoon" aria-hidden="true"><IcBel width={22} height={22} /></span>
          <span className="rij-inhoud">
            <strong>{bijna} {bijna === 1 ? 'garantie' : 'garanties'} binnen {GARANTIE_DAGEN} dagen</strong>
            <small>{alleenBijna ? 'Toon weer alle spullen' : 'Bekijk de opgegeven einddatums'}</small>
          </span>
          {alleenBijna ? <IcSluit width={18} height={18} /> : <IcPijl width={18} height={18} strokeWidth={1.5} />}
        </button>
      )}
      {tab === 'spullen' && alleenBijna && <p className="stil-tekst sp-uitleg">{WETTELIJKE_UITLEG}</p>}

      {tab === 'spullen' && alle.length > 0 && (
        <div className="sp-filters">
          {ruimtes.length > 0 && (
            <KiesKnop titel="Ruimte" icoon={<IcHuis width={16} height={16} />} waarde={ruimte ?? '*'} zet={w => zetRuimteKeuze(w === '*' ? null : w)}
              keuzes={[{ id: '*', naam: 'Alle ruimtes', n: alle.length }, ...ruimtes.map(r => ({ id: r.sleutel, naam: r.naam, n: r.spullen.length }))]} />
          )}
          <KiesKnop titel="Volgorde" icoon={<IcSchuiven width={16} height={16} />} waarde={volgorde} zet={w => zetVolgorde(w as Volgorde)}
            keuzes={(sp.ruimtes ? ['ruimte', 'naam', 'garantie'] as const : ['naam', 'garantie'] as const).map(id => ({ id, naam: VOLGORDE_NAAM[id] }))} />
        </div>
      )}

      <div role="tabpanel" id={`paneel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'spullen' ? (
          spullen.length ? (
            groepen.map((groep, i) => (
              <section key={groep.sleutel} className="sp-groep" aria-labelledby={groep.naam ? `h-ruimte-${i}` : undefined}>
                {groep.naam && <h2 id={`h-ruimte-${i}`}>{groep.naam} <span className="sp-aantal" aria-label={`${groep.spullen.length} ${groep.spullen.length === 1 ? 'spul' : 'spullen'}`}>{groep.spullen.length}</span></h2>}
                <ul className="sp-kaarten">{groep.spullen.map(s => <SpulKaart key={s.id} sp={sp} s={s} />)}</ul>
              </section>
            ))
          ) : alle.length ? <p className="stil-tekst sp-leeg">{zoek ? `Niets gevonden voor "${zoek}".` : 'Geen spullen met deze keuze.'}</p> : (
            <section className="rust" aria-label="Nog geen spullen">
              <span className="rust-cirkel sp-leeg-icoon" aria-hidden="true"><IcDoos width={26} height={26} /></span>
              <p className="rust-titel">Nog geen spullen.</p>
              <p className="rust-tekst">Bewaar een aankoop met de bon erbij, dan vind je hem altijd terug.</p>
              <button type="button" className="knop" onClick={() => zetNieuwSpul(true)}>Spul toevoegen</button>
            </section>
          )
        ) : (
          documenten.length ? (
            <ul className="lijst sp-lijst">
              {documenten.map(d => (
                <li key={d.id} className="rij">
                  <button type="button" className="rij-knop" onClick={() => openSpullen(`document/${encodeURIComponent(d.id)}`)}>
                    <span className="sp-tegel vlak-b" aria-hidden="true"><IcDocument width={22} height={22} /></span>
                    <span className="rij-inhoud">
                      <span className="rij-titel">{d.titel}</span>
                      <span className="rij-sub"><span className="plek">{documentSub(sp, d)}</span></span>
                    </span>
                    <IcPijl className="rij-pijl" />
                  </button>
                </li>
              ))}
            </ul>
          ) : zoek ? <p className="stil-tekst sp-leeg">Niets gevonden voor "{zoek}".</p> : (
            <section className="rust" aria-label="Nog geen documenten">
              <span className="rust-cirkel sp-leeg-icoon" aria-hidden="true"><IcDocument width={26} height={26} /></span>
              <p className="rust-titel">Nog geen documenten.</p>
              <p className="rust-tekst">Een foto van een bon of een PDF-factuur is genoeg.</p>
              <button type="button" className="knop" onClick={() => bestand.current?.click()}>Document toevoegen</button>
            </section>
          )
        )}
      </div>

      {tab === 'documenten' && (sp.onvoltooid?.length ?? 0) > 0 && (
        <section className="sp-prullenbak" aria-labelledby="h-onvoltooid">
          <h2 id="h-onvoltooid" className="sectie-kop">Niet afgerond</h2>
          <ul className="lijst">
            {sp.onvoltooid!.map(d => (
              <li key={d.id} className="rij sp-weg">
                <span className="rij-inhoud">
                  <span className="rij-titel">{d.titel}</span>
                  <span className="rij-sub"><span className="plek">{d.upload === 'mislukt' ? 'Geweigerd: dit bestand kon niet worden bewaard' : 'Het bestand is nog niet (goed) aangekomen'}. Kies het bestand opnieuw.</span></span>
                </span>
                <button type="button" className="knop klein stil" onClick={() => sp.documentVerwijderen(d.id)}>Weghalen</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {prullenbak.length > 0 && (
        <section className="sp-prullenbak" aria-labelledby="h-prullenbak">
          <h2 id="h-prullenbak" className="sectie-kop">
            <button type="button" className="link uitklap" aria-expanded={toonPrullenbak} onClick={() => zetToonPrullenbak(x => !x)}>
              Prullenbak <span className="teller">{prullenbak.length}</span> <IcPijl className={'uitklap-pijl' + (toonPrullenbak ? ' open' : '')} width={16} height={16} />
            </button>
          </h2>
          {toonPrullenbak && (
            <ul className="lijst">
              {prullenbak.map(p => (
                <li key={p.id} className="rij sp-weg">
                  <span className="rij-inhoud">
                    <span className="rij-titel">{p.naam}</span>
                    <span className="rij-sub"><span className="plek">Terug te zetten tot {datumMetJaar(terugzettenTot(p.op))}</span></span>
                  </span>
                  <button type="button" className="knop klein stil" onClick={p.terug}>Terugzetten</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <BestandKiezer invoer={bestand} sp={sp} />
      {nieuwSpul && <SpulVenster sluit={() => zetNieuwSpul(false)} opBewaard={id => openSpullen(`spul/${encodeURIComponent(id)}`)} />}
    </div>
  );
}

/** Een verborgen bestandskeuze (PDF of foto); de invoer zelf staat in SpullenLaag. */
function BestandKiezer({ invoer, sp, spulId }: { invoer: React.RefObject<HTMLInputElement | null>; sp: SpullenContext; spulId?: string }) {
  return (
    <input ref={invoer} type="file" hidden accept="application/pdf,image/*" data-testid="bestand-kiezen"
      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) sp.startInvoer({ soort: 'bestand', bestand: f }, { spulId }); }} />
  );
}

/**
 * Eén spul in de lijst: foto, naam, documenten en de ingevoerde garantie. De app berekent nooit een einddatum en zegt nooit
 * "verlopen" (docs/thuisplanner-spullen-documenten.md §4.4).
 */
function SpulKaart({ sp, s }: { sp: SpullenContext; s: Spul }) {
  const { vandaag, openSpullen } = useApp();
  const n = documentenVan(sp.gegevens, s.id).length, garantie = garantieStand(s, vandaag);
  return (
    <li>
      <button type="button" className="sp-kaart" onClick={() => openSpullen(`spul/${encodeURIComponent(s.id)}`)}>
        {s.foto ? <img className="sp-foto" src={s.foto} alt="" /> : <span className="sp-foto leeg" aria-hidden="true"><IcSpullen width={26} height={26} strokeWidth={1.4} /></span>}
        <span className="rij-inhoud">
          <span className="sp-naam">{s.naam}</span>
          <span className="sp-aantal-docs">{n} {n === 1 ? 'document' : 'documenten'}</span>
          <span className={garantie.soort === 'bijna' ? 'sp-garantie bijna' : 'sp-garantie'}>
            {garantie.soort === 'bijna' && <IcBel width={14} height={14} />}{garantieTekst(garantie)}</span>
        </span>
        <IcPijl className="sp-pijl" width={18} height={18} strokeWidth={1.5} />
      </button>
    </li>
  );
}

/** Een knop met de huidige keuze; een tik opent de keuzes bij de knop. */
function KiesKnop({ titel, icoon, waarde, zet, keuzes }: {
  titel: string; icoon: ReactNode; waarde: string; zet: (id: string) => void; keuzes: { id: string; naam: string; n?: number }[];
}) {
  const [open, zetOpen] = useState(false);
  const knop = useRef<HTMLButtonElement>(null);
  const nu = keuzes.find(k => k.id === waarde)!;
  return (
    <>
      <button type="button" ref={knop} className="sp-kies" aria-haspopup="dialog" aria-expanded={open} aria-label={`${titel}: ${nu.naam}`} onClick={() => zetOpen(true)}>
        {icoon}<span>{nu.naam}</span><IcOmlaag width={16} height={16} strokeWidth={1.6} />
      </button>
      {open && (
        <Venster titel={titel} sluit={() => zetOpen(false)} bij={knop.current}>
          <ul className="menu-lijst">
            {keuzes.map(k => (
              <li key={k.id}>
                <button type="button" className="menu-rij" aria-pressed={k.id === waarde} onClick={() => { zet(k.id); zetOpen(false); }}>
                  <span className="rij-inhoud"><span>{k.naam}</span></span>
                  {k.n !== undefined && <span className="teller">{k.n}</span>}
                  <span className="sp-gekozen" aria-hidden="true">{k.id === waarde && <IcVink width={18} height={18} />}</span>
                </button>
              </li>
            ))}
          </ul>
        </Venster>
      )}
    </>
  );
}

function documentSub(sp: SpullenContext, d: Document): string {
  const bij = spullenVan(sp.gegevens, d.id).map(s => s.naam);
  return [SOORT_NAAM[d.soort], d.datum && datumMetJaar(d.datum), bij.length ? `bij ${bij.join(', ')}` : 'niet gekoppeld',
    d.zichtbaarheid === 'persoonlijk' ? 'alleen voor jou' : null].filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------- Het aankoopdossier

const PRODUCT: SpulVeld[] = ['categorie', 'merk', 'model', 'serienummer'];
const PRODUCT_MET_RUIMTE: SpulVeld[] = ['ruimte', ...PRODUCT];
const AANKOOP: SpulVeld[] = ['aankoopdatum', 'winkel', 'prijs', 'bestelnummer'];

function VeldRij({ s, veld }: { s: Spul; veld: SpulVeld }) {
  const status = veldStatus(s, veld);
  return (
    <div className="detail-rij statisch">
      <span className="detail-label">{VELD_NAAM[veld]}</span>
      <span className="detail-waarde">
        {status === 'ontbreekt' ? <span className="sp-ontbreekt">ontbreekt</span> : veldWaarde(s, veld)}
        {status === 'voorstel' && <span className="sp-voorstel">controleer</span>}
      </span>
    </div>
  );
}

function SpulPagina({ sp, id }: { sp: SpullenContext; id: string }) {
  const { openSpullen } = useApp();
  const s = sp.gegevens.spullen.find(x => x.id === id && !x.verwijderdOp);
  const [bewerk, zetBewerk] = useState(false);
  const [koppel, zetKoppel] = useState(false);
  const [weg, zetWeg] = useState(false);
  const bestand = useRef<HTMLInputElement>(null);
  if (!s) return <NietGevonden wat="Dit spul" />;
  const docs = documentenVan(sp.gegevens, s.id);
  return (
    <div className="scherm spullen">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => openSpullen('')}><IcLinks width={18} height={18} /> Spullen</button>
        <div className="sp-kop">{s.foto ? <img className="sp-foto" src={s.foto} alt="" /> : <span className="sp-tegel groot vlak-a" aria-hidden="true"><IcDoos width={28} height={28} /></span>}<h1 className="sp-titel">{s.naam}</h1></div>
        {s.zichtbaarheid === 'persoonlijk' && <p className="kop-sub">Alleen voor jou</p>}
      </header>
      <DemoNoot sp={sp} />

      <section className="vak-blok" aria-labelledby="h-product">
        <h2 id="h-product" className="sp-blok-kop">Product</h2>
        <div className="detail-rijen">{(sp.ruimtes ? PRODUCT_MET_RUIMTE : PRODUCT).map(v => <VeldRij key={v} s={s} veld={v} />)}</div>
      </section>
      <section className="vak-blok" aria-labelledby="h-aankoop">
        <h2 id="h-aankoop" className="sp-blok-kop">Aankoop</h2>
        <div className="detail-rijen">{AANKOOP.map(v => <VeldRij key={v} s={s} veld={v} />)}</div>
      </section>
      <section className="vak-blok" aria-labelledby="h-garantie">
        <h2 id="h-garantie" className="sp-blok-kop">Garantie</h2>
        <div className="detail-rijen">
          <VeldRij s={s} veld="garantieTot" />
          {(s.extraGarantieTot || s.extraGarantieAanbieder) && <><VeldRij s={s} veld="extraGarantieTot" /><VeldRij s={s} veld="extraGarantieAanbieder" /></>}
        </div>
        <p className="stil-tekst sp-uitleg">{WETTELIJKE_UITLEG}</p>
      </section>
      <section className="vak-blok" aria-labelledby="h-documenten">
        <div className="vak-blok-kop"><h2 id="h-documenten" className="sp-blok-kop">Documenten</h2></div>
        {docs.length ? (
          <ul className="lijst sp-docs">
            {docs.map(d => (
              <li key={d.id} className="rij">
                <button type="button" className="rij-knop" onClick={() => openSpullen(`document/${encodeURIComponent(d.id)}`)}>
                  <span className="lid-avatar vak-icoon" aria-hidden="true"><IcDocument width={20} height={20} /></span>
                  <span className="rij-inhoud">
                    <span className="rij-titel">{d.titel}</span>
                    <span className="rij-sub"><span className="plek">{SOORT_NAAM[d.soort]}</span></span>
                  </span>
                  <IcPijl className="rij-pijl" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="stil-tekst">Nog geen bon of factuur bij dit spul.</p>}
        <div className="keuzes sp-acties">
          <button type="button" className="knop klein stil" onClick={() => bestand.current?.click()}>Bestand toevoegen</button>
          <button type="button" className="knop klein stil" onClick={() => zetKoppel(true)}>Bestaand document koppelen</button>
        </div>
      </section>

      <SpulTaken spulId={s.id} naam={s.naam} persoonlijk={s.zichtbaarheid === 'persoonlijk'} />

      <div className="detail-acties sp-onder">
        <button type="button" className="knop breed stil" onClick={() => zetBewerk(true)}>Aanpassen</button>
        {!weg ? <button type="button" className="knop breed gevaar" onClick={() => zetWeg(true)}>Verwijderen</button> : (
          <div className="detail-bevestig" role="group" aria-label="Verwijderen bevestigen">
            <p className="stil-tekst">{s.naam} gaat naar de prullenbak (30 dagen terug te zetten). De documenten blijven bewaard, tenzij je ze meeneemt.</p>
            <button type="button" className="knop breed gevaar" onClick={() => { sp.spulVerwijderen(s.id); openSpullen(''); }}>Alleen het spul</button>
            {docs.length > 0 && <button type="button" className="knop breed stil-gevaar" onClick={() => { sp.spulVerwijderen(s.id, true); openSpullen(''); }}>Ook de documenten</button>}
            <button type="button" className="knop breed stil" onClick={() => zetWeg(false)}>Niet verwijderen</button>
          </div>
        )}
      </div>

      <BestandKiezer invoer={bestand} sp={sp} spulId={s.id} />
      {bewerk && <SpulVenster bestaand={s} sluit={() => zetBewerk(false)} />}
      {koppel && <KoppelVenster spulId={s.id} sluit={() => zetKoppel(false)} />}
    </div>
  );
}

/**
 * Taken bij een spul (onderhoud, garantie): gewone taken met een verwijzing naar het spul (tasks.possession_id). Ze staan
 * ook in de Agenda en op Vandaag, zoals elke taak; hier alleen de taken van dit spul.
 */
function SpulTaken({ spulId, naam, persoonlijk }: { spulId: string; naam: string; persoonlijk: boolean }) {
  const app = useApp();
  const [titel, zetTitel] = useState('');
  const taken = app.staat.items.filter(isTaak).filter(t => t.spulId === spulId);
  const open = taken.filter(t => !t.klaar), klaar = taken.filter(t => t.klaar);
  const voegToe = (e: React.FormEvent) => {
    e.preventDefault();
    const tekst = titel.trim().replace(/\s+/g, ' ');
    if (!tekst) return;
    zetTitel('');
    invoer.bewaar([tekst]);
  };
  const invoer = useInvoerRij(`spul:${spulId}`, async ([tekst]) => {
    const t: Taak = { id: nieuwId('t'), soort: 'taak', titel: tekst, datum: null, voor: null, klaar: false, klaarOp: null, spulId };
    return !(await app.toevoegen([t], `${tekst} staat bij de taken van ${naam}`)).length;
  });
  // Taken zijn voor iedereen zichtbaar: een persoonlijk spul krijgt er geen (ook de database weigert dat).
  if (persoonlijk) {
    return (
      <section className="vak-blok" aria-labelledby="h-taken">
        <h2 id="h-taken" className="sp-blok-kop">Taken</h2>
        <p className="stil-tekst">{TAKEN_ALLEEN_GEDEELD}</p>
      </section>
    );
  }
  return (
    <section className="vak-blok" aria-labelledby="h-taken">
      <h2 id="h-taken" className="sp-blok-kop">Taken</h2>
      {taken.length ? (
        <ul className="lijst sp-docs">{[...open, ...klaar].map(t => <TaakRij key={t.id} t={t} />)}</ul>
      ) : <p className="stil-tekst">Nog geen taken bij dit spul, zoals onderhoud.</p>}
      <form className="sp-taak-nieuw" onSubmit={voegToe} noValidate>
        <label className="sr-only" htmlFor="sp-taak">Nieuwe taak bij {naam}</label>
        <input id="sp-taak" value={titel} onChange={e => zetTitel(e.target.value)} placeholder="Bijvoorbeeld: filter schoonmaken" maxLength={200} autoComplete="off" />
        <button type="submit" className="knop klein stil" disabled={!titel.trim()}>Toevoegen</button>
      </form>
      <NietOpgeslagen invoer={invoer} />
    </section>
  );
}

// ---------------------------------------------------------------- Eén document

function DocumentPagina({ sp, id }: { sp: SpullenContext; id: string }) {
  const { openSpullen, meld } = useApp();
  const d = sp.gegevens.documenten.find(x => x.id === id && !x.verwijderdOp);
  const [koppel, zetKoppel] = useState(false);
  const [bewerk, zetBewerk] = useState(false);
  const [weg, zetWeg] = useState(false);
  const bestand = useBestand(sp, d);
  if (!d) return <NietGevonden wat="Dit document" />;
  const bij = spullenVan(sp.gegevens, d.id);
  const label = d.type === 'application/pdf' ? 'PDF openen' : 'Openen';
  return (
    <div className="scherm spullen">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => openSpullen('documenten')}><IcLinks width={18} height={18} /> Documenten</button>
        <div className="sp-kop"><span className="sp-tegel groot vlak-b" aria-hidden="true"><IcDocument width={28} height={28} /></span><h1 className="sp-titel">{d.titel}</h1></div>
        <p className="kop-sub">{SOORT_NAAM[d.soort]}{d.datum ? ` · ${datumMetJaar(d.datum)}` : ''}{d.zichtbaarheid === 'persoonlijk' ? ' · alleen voor jou' : ''}</p>
      </header>
      <DemoNoot sp={sp} />

      {bestand.url && d.type !== 'application/pdf' && <img className="sp-afbeelding" src={bestand.url} alt={`Afbeelding van ${d.titel}`} />}
      {/* Een echte link waar je zelf op tikt: een klik na een await blokkeert Safari op de iPhone als pop-up. */}
      {bestand.url ? (
        <a className="knop breed" href={bestand.url} target="_blank" rel="noopener noreferrer" download={d.type === 'application/pdf' ? undefined : d.titel}>{label}</a>
      ) : (
        <button type="button" className="knop breed" disabled={bestand.staat === 'laden'}
          onClick={() => meld(bestand.staat === 'niet-bewaard' ? 'In de demo wordt je eigen bestand niet bewaard; alleen de voorbeelden zijn te openen.' : 'Het bestand kon niet worden geopend.')}>{label}</button>
      )}
      <p className="stil-tekst sp-uitleg">{d.type === 'application/pdf' ? 'Een PDF opent buiten de app, in de viewer van je toestel.' : 'Opent buiten de app.'}</p>

      <section className="vak-blok" aria-labelledby="h-bij">
        <h2 id="h-bij" className="sp-blok-kop">Hoort bij</h2>
        {bij.length ? (
          <ul className="lijst sp-docs">
            {bij.map(s => (
              <li key={s.id} className="rij sp-bij">
                <button type="button" className="rij-knop" onClick={() => openSpullen(`spul/${encodeURIComponent(s.id)}`)}>
                  <span className="rij-inhoud"><span className="rij-titel">{s.naam}</span></span>
                </button>
                <button type="button" className="tekstknop" onClick={() => sp.ontkoppel(d.id, s.id)} aria-label={`Ontkoppelen van ${s.naam}`}>Ontkoppelen</button>
              </li>
            ))}
          </ul>
        ) : <p className="stil-tekst">Nog aan geen spul gekoppeld.</p>}
        <div className="keuzes sp-acties"><button type="button" className="knop klein stil" onClick={() => zetKoppel(true)}>Koppelen aan…</button></div>
      </section>

      <div className="detail-acties sp-onder">
        <button type="button" className="knop breed stil" onClick={() => zetBewerk(true)}>Aanpassen</button>
        {!weg ? <button type="button" className="knop breed gevaar" onClick={() => zetWeg(true)}>Verwijderen</button> : (
          <div className="detail-bevestig" role="group" aria-label="Verwijderen bevestigen">
            <p className="stil-tekst">Het document gaat naar de prullenbak en is 30 dagen terug te zetten. Daarna zijn het document en het bestand echt weg.</p>
            <button type="button" className="knop breed gevaar" onClick={() => { sp.documentVerwijderen(d.id); openSpullen('documenten'); }}>Naar de prullenbak</button>
            <button type="button" className="knop breed stil" onClick={() => zetWeg(false)}>Niet verwijderen</button>
          </div>
        )}
      </div>
      {koppel && <KoppelVenster documentId={d.id} sluit={() => zetKoppel(false)} />}
      {bewerk && <DocumentVenster bestaand={d} magZichtbaarheid={magZichtbaarheidWisselen(d, sp.ik)} sluit={() => zetBewerk(false)} />}
    </div>
  );
}

/**
 * Het bestand als blob-adres, klaargezet zodra het document opent (nooit een publieke URL, niets in de browseropslag);
 * vrijgegeven bij het sluiten. Het echte pad haalt hier later een kort geldige ondertekende link op (§6.2).
 */
function useBestand(sp: SpullenContext, d: Document | undefined): { url: string | null; staat: 'laden' | 'klaar' | 'niet-bewaard' | 'fout' } {
  const [st, zetSt] = useState<{ url: string | null; staat: 'laden' | 'klaar' | 'niet-bewaard' | 'fout' }>({ url: null, staat: 'laden' });
  useEffect(() => {
    if (!d) return;
    let weg = false, u: string | null = null;
    void sp.openBestand(d).then(b => {
      if (weg) return;
      if (b instanceof Blob) { u = URL.createObjectURL(b); zetSt({ url: u, staat: 'klaar' }); }
      else zetSt({ url: null, staat: b === 'niet-bewaard' ? 'niet-bewaard' : 'fout' });
    }, () => { if (!weg) zetSt({ url: null, staat: 'fout' }); });
    return () => { weg = true; if (u) URL.revokeObjectURL(u); };
    // Alleen opnieuw bij een ander document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id]);
  return st;
}

function NietGevonden({ wat }: { wat: string }) {
  const { openSpullen } = useApp();
  return (
    <div className="scherm spullen">
      <header className="kop"><button type="button" className="terug-link" onClick={() => openSpullen('')}><IcLinks width={18} height={18} /> Spullen</button></header>
      <p className="stil-tekst" role="status">{wat} bestaat niet (meer), of je kunt het niet zien.</p>
    </div>
  );
}
