// F8 Vakanties (V1.3, vormgeving ronde 2): het overzicht en één vakantie met Regelen, Inpakken en Notities
// (docs/thuisplanner-vakanties.md §4 en §16). Rustig en verzorgd: kaarten met een duidelijke hiërarchie, voortgang waar
// het helpt, grote tikvlakken; alleen de bestaande ontwerptokens. Gedrag, koppelingen en ongedaan maken ongewijzigd.
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useApp } from '../lib/context';
import { dagLabel, plusDagen, verschilInDagen } from '../lib/datum';
import { splitsBoodschappen } from '../lib/boodschappen';
import { nieuwId } from '../lib/store';
import { isBoodschap, isTaak } from '../lib/vandaag';
import type { Boodschap, PakDoel, Pakitem, Taak, TaakMoment, Vakantie, VakantieKoppeling } from '../lib/types';
import {
  actueelVanaf, VANGNET_DAGEN, MOMENT_REGEL, MOMENT_REGEL_KOP, aftelling, doelSleutel, fase, groepen, inAgendaRegel, inDoel, isVoorbij, legeVoorbereidingTekst, leesVoorkeur,
  momentVanVakantie, overneemBronnen, pakGroepen, periode, taakSoort, wanneerInAgenda, zelfdeDoel, zetVoorkeur,
} from '../lib/vakantie';
import { MomentKeuze } from '../components/Keuzepanelen';
import { NuKopenKnop, TaakRij, Vinkje } from '../components/Rijen';
import { SyncLabel } from '../components/Lokaal';
import { IcKoffer, IcLabel, IcLinks, IcPijl, IcPlus, IcPunten, IcVink } from '../components/Iconen';
import { Landschap, tafereelVan } from '../components/Landschap';
import { NietOpgeslagen, useInvoerRij } from '../components/NietOpgeslagen';
import {
  OpnieuwVenster, OvernemenVenster, PakitemVenster, PaklijstVenster, VakantieBoodschapVenster, VakantieVenster,
} from '../components/VakantieVensters';

export function Vakanties() {
  const { vakantie, staat } = useApp();
  const v = vakantie ? staat.vakanties.find(x => x.id === vakantie) : undefined;
  if (v) return <VakantiePagina key={v.id} v={v} />;
  return <VakantieLijst nietGevonden={!!vakantie} />;
}

/** Een rustige voortgangsbalk (alleen tokens; de breedte is het enige vaste gegeven). */
export function Voortgang({ klaar, totaal, label, klein }: { klaar: number; totaal: number; label: string; klein?: boolean }) {
  const pct = totaal ? Math.round((klaar / totaal) * 100) : 0;
  return (
    <span className={'voortgang' + (klein ? ' klein' : '') + (totaal && klaar === totaal ? ' vol' : '')} role="progressbar"
      aria-label={label} aria-valuemin={0} aria-valuemax={totaal} aria-valuenow={klaar}>
      <span className="voortgang-balk" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Een klein getekend landschap naast een vakantie. */
function VakantieBeeld({ v }: { v: Vakantie }) {
  return <span className="vak-beeld" aria-hidden="true"><Landschap soort={tafereelVan(v)} id={`klein-${v.id}`} /></span>;
}

/** Wat er nog te doen is: "3 te regelen" en "7/40 ingepakt"; niets als er niets is. */
function useStand(v: Vakantie | undefined): { regelen?: string; ingepakt?: string; voorlezen: string } {
  const { staat } = useApp();
  const taken = staat.items.filter(isTaak).filter(t => t.vakantieId === v?.id && v), open = taken.filter(t => !t.klaar).length;
  const pak = staat.pakitems.filter(p => p.vakantieId === v?.id), ingepakt = pak.filter(p => p.ingepakt).length;
  const regelen = taken.length ? (open ? `${open} te regelen` : 'Alles geregeld') : undefined;
  return {
    regelen, ingepakt: pak.length ? `${ingepakt}/${pak.length} ingepakt` : undefined,
    voorlezen: [regelen, pak.length && `${ingepakt} van ${pak.length} ingepakt`].filter(Boolean).map(t => `, ${t}`).join(''),
  };
}

/** De aftelling als groot getal ("9 dagen") of als korte tekst ("morgen", "dag 3 van 15"). */
function Teller({ v }: { v: Vakantie }) {
  const { vandaag } = useApp();
  const f = fase(v, vandaag);
  if (!v.vertrek) return <span className="vak-teller-tekst stil">geen datum</span>;
  const n = verschilInDagen(vandaag, v.vertrek);
  if (f === 'komend' && n > 1) return <span className="vak-teller" aria-hidden="true"><small>nog</small><strong>{n}</strong><small>dagen</small></span>;
  const a = aftelling(v, vandaag)!;
  return <span className={'vak-teller-tekst' + (f === 'nu' ? ' nu' : '')}>{a.charAt(0).toLowerCase() + a.slice(1)}</span>;
}

// ---------------------------------------------------------------- Overzicht

function VakantieLijst({ nietGevonden }: { nietGevonden: boolean }) {
  const { staat, vandaag, gaNaar, openVakantie } = useApp();
  const [nieuw, zetNieuw] = useState(false);
  const [toonEerder, zetToonEerder] = useState(false);
  const { nu, komend, eerder } = groepen(staat.vakanties, vandaag);
  const naam = (v: Vakantie, stand = '') => {
    const a = aftelling(v, vandaag);
    return `${v.naam}, ${periode(v, vandaag)}${a ? `, ${a.toLowerCase()}` : ''}${stand}. Openen`;
  };
  const kaart = (v: Vakantie, isNu = false) => (
    <li key={v.id}>
      <button type="button" className={'vak-kaart' + (isNu ? ' nu' : '')} onClick={() => openVakantie(v.id)} aria-label={naam(v)}>
        <VakantieBeeld v={v} />
        <span className="vak-kaart-tekst">
          {isNu && <span className="vak-kaart-label">Nu op vakantie</span>}
          <span className="vak-kaart-naam">{v.naam}</span>
          {v.bestemming && <span className="vak-kaart-bestemming">{v.bestemming}</span>}
          <span className="vak-kaart-periode">{periode(v, vandaag)}<SyncLabel sync={v.sync} /></span>
        </span>
        <Teller v={v} />
      </button>
    </li>
  );
  // De eerste vakantie waar je naartoe leeft krijgt een grote kaart; de andere blijven compact.
  const eerste = nu[0] ?? komend.find(v => v.vertrek);
  const stand = useStand(eerste);
  const groteKaart = (v: Vakantie, isNu: boolean) => (
    <li key={v.id}>
      <button type="button" className={'vak-kaart groot' + (isNu ? ' nu' : '')} onClick={() => openVakantie(v.id)} aria-label={naam(v, stand.voorlezen)}>
        <span className="vak-omslag"><Landschap soort={tafereelVan(v)} id={`groot-${v.id}`} /><span className="vak-omslag-label">{aftelling(v, vandaag)}</span></span>
        <span className="vak-kaart-tekst">
          {isNu && <span className="vak-kaart-label">Nu op vakantie</span>}
          <span className="vak-kaart-naam">{v.naam}</span>
          <span className="vak-kaart-periode">{v.bestemming && <span className="vak-kaart-bestemming">{v.bestemming}</span>}{periode(v, vandaag)}<SyncLabel sync={v.sync} /></span>
          {stand.voorlezen && (
            <span className="vak-stand">
              {stand.regelen && <span><IcVink width={16} height={16} />{stand.regelen}</span>}
              {stand.ingepakt && <span><IcKoffer width={16} height={16} />{stand.ingepakt}</span>}
            </span>
          )}
        </span>
      </button>
    </li>
  );
  const lijst = (vs: Vakantie[], isNu = false) => <ul className="vak-kaarten">{vs.map(v => (v === eerste ? groteKaart(v, isNu) : kaart(v, isNu)))}</ul>;
  return (
    <div className="scherm vakanties">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => gaNaar('meer')}><IcLinks width={18} height={18} /> Meer</button>
        <div className="kop-regel">
          <h1>Vakanties</h1>
          <button type="button" className="icoonknop vak-plus" aria-label="Nieuwe vakantie" onClick={() => zetNieuw(true)}><IcPlus /></button>
        </div>
      </header>
      {nietGevonden && <p className="stil-tekst vak-weg" role="status">Die vakantie bestaat niet (meer).</p>}

      {!staat.vakanties.length ? (
        <section className="rust" aria-label="Nog geen vakanties">
          <span className="vak-omslag"><Landschap soort="kust" id="leeg" /></span>
          <p className="rust-titel">Nog geen vakanties.</p>
          <p className="rust-tekst">Plan je eerste vakantie: de paklijst kun je daarna steeds hergebruiken.</p>
          <button type="button" className="knop vak-eerste" onClick={() => zetNieuw(true)}>Vakantie toevoegen</button>
        </section>
      ) : (
        <>
          {nu.length > 0 && (
            <section aria-labelledby="h-vak-nu">
              <h2 id="h-vak-nu" className="sectie-kop">Nu</h2>
              {lijst(nu, true)}
            </section>
          )}
          {komend.length > 0 && (
            <section aria-labelledby="h-vak-komend">
              <h2 id="h-vak-komend" className="sectie-kop">Komend</h2>
              {lijst(komend)}
            </section>
          )}
          {eerder.length > 0 && (
            <section aria-labelledby="h-vak-eerder" className="vak-eerder">
              <h2 id="h-vak-eerder" className="sectie-kop">
                <button type="button" className="link uitklap" aria-expanded={toonEerder} onClick={() => zetToonEerder(x => !x)}>
                  Eerder <span className="teller">{eerder.length}</span> <IcPijl className={'uitklap-pijl' + (toonEerder ? ' open' : '')} width={16} height={16} />
                </button>
              </h2>
              {toonEerder && (
                <ul className="lijst vak-eerder-lijst">
                  {eerder.map(v => (
                    <li key={v.id} className="rij">
                      <button type="button" className="rij-knop" onClick={() => openVakantie(v.id)} aria-label={naam(v)}>
                        <span className="rij-inhoud">
                          <span className="rij-titel">{v.naam}</span>
                          <span className="rij-sub"><span>{periode(v, vandaag)}</span>{v.bestemming && <span className="plek">{v.bestemming}</span>}</span>
                        </span>
                        <IcPijl className="rij-pijl" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
      {nieuw && <VakantieVenster sluit={() => zetNieuw(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Eén vakantie

type Onderdeel = 'regelen' | 'inpakken' | 'notities';
const ONDERDELEN: { id: Onderdeel; label: string }[] = [
  { id: 'regelen', label: 'Regelen' }, { id: 'inpakken', label: 'Inpakken' }, { id: 'notities', label: 'Notities' },
];

function VakantiePagina({ v }: { v: Vakantie }) {
  const app = useApp();
  const { vandaag, openVakantie, vakantieOpenen, vakantieSluiten } = app;
  const [onderdeel, zetOnderdeel] = useState<Onderdeel>(() => {
    const o = leesVoorkeur('onderdeel');
    return o === 'inpakken' || o === 'notities' ? o : 'regelen';
  });
  const [aanpassen, zetAanpassen] = useState(false);
  const kies = (o: Onderdeel) => { zetOnderdeel(o); zetVoorkeur('onderdeel', o); };
  const voorbij = isVoorbij(v, vandaag);
  // Een afgelopen vakantie: de paklijst gaat pas mee zolang je hem bekijkt (lokale modus; §14.3).
  useEffect(() => {
    if (!voorbij) return;
    vakantieOpenen(v.id);
    return () => vakantieSluiten(v.id);
  }, [voorbij, v.id, vakantieOpenen, vakantieSluiten]);
  const a = aftelling(v, vandaag);
  return (
    <div className="scherm vakantie">
      <div className="vak-navigatie">
        <button type="button" className="terug-link" onClick={() => openVakantie(null)}><IcLinks width={18} height={18} /> Vakanties</button>
        <button type="button" className="icoonknop" aria-label={`${v.naam} aanpassen`} onClick={() => zetAanpassen(true)}><IcPunten /></button>
      </div>
      <header className="vak-held">
        <div className="vak-omslag">
          <Landschap soort={tafereelVan(v)} id={`kop-${v.id}`} />
          {a && <p className={'vak-aftelling' + (voorbij ? ' voorbij' : '') + (fase(v, vandaag) === 'nu' ? ' nu' : '')}>{a}</p>}
        </div>
        <div className="vak-held-tekst">
          <h1>{v.naam}</h1>
          {v.bestemming && <p className="vak-held-bestemming">{v.bestemming}</p>}
          <p className="vak-held-sub"><span>{periode(v, vandaag)}</span><SyncLabel sync={v.sync} /></p>
        </div>
      </header>

      <div className="vak-tabs" role="tablist" aria-label="Onderdelen">
        {ONDERDELEN.map(o => (
          <button key={o.id} type="button" role="tab" id={`tab-${o.id}`} aria-selected={onderdeel === o.id} aria-controls={`paneel-${o.id}`}
            className={'vak-tab' + (onderdeel === o.id ? ' aan' : '')} onClick={() => kies(o.id)}>{o.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`paneel-${onderdeel}`} aria-labelledby={`tab-${onderdeel}`} className="vak-paneel">
        {onderdeel === 'regelen' && <Regelen v={v} />}
        {onderdeel === 'inpakken' && <Inpakken v={v} />}
        {onderdeel === 'notities' && <Notities v={v} />}
      </div>
      {aanpassen && <VakantieVenster bestaand={v} sluit={() => zetAanpassen(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Regelen: voorbereidingen (taken) en boodschappen

/** De kop van een inklapbaar blok: titel en voortgang blijven altijd zichtbaar; de hele kop is de knop. */
export function BlokKop({ id, titel, tel, open, wissel }: { id: string; titel: string; tel?: string; open: boolean; wissel: () => void }) {
  return (
    <div className="vak-blok-kop">
      <h2 id={id}>
        <button type="button" className="vak-blok-knop" aria-expanded={open} aria-controls={`${id}-inhoud`} onClick={wissel}>
          <span className="vak-blok-tekst"><span className="vak-blok-titel">{titel}</span>{tel && <span className="vak-blok-tel">{tel}</span>}</span>
          <IcPijl className={'uitklap-pijl' + (open ? ' open' : '')} width={18} height={18} />
        </button>
      </h2>
    </div>
  );
}

/** Afgeronde items compact onder één regel ("3 afgerond · tonen"); terugzetten kan in de uitgeklapte lijst. */
function Afgerond({ aantal, woord, lijstNaam, children }: { aantal: number; woord: string; lijstNaam: string; children: ReactNode }) {
  const [toon, zetToon] = useState(false);
  if (!aantal) return null;
  return (
    <div className="afgerond vak-afgerond">
      <button type="button" className="link afgerond-knop" aria-expanded={toon} onClick={() => zetToon(x => !x)}>
        {aantal} {woord} {toon ? '· verbergen' : '· tonen'}
      </button>
      {toon && <ul className="lijst vak-lijst" aria-label={lijstNaam}>{children}</ul>}
    </div>
  );
}

type RegelBlok = 'voorbereiding' | 'boodschappen';

const meervoud = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

/**
 * "Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek" (tekst van Bas, 30 november 2026), met "(zodra er een
 * vertrekdatum is)" als een relatieve keuze nog op een vertrek wacht (B4).
 */
export function momentRegel(v: Vakantie): string {
  const m = momentVanVakantie(v);
  const wacht = m !== 'direct' && m !== 'alleen-vakantie' && !v.vertrek;
  return `${MOMENT_REGEL_KOP} · ${MOMENT_REGEL[m]}${wacht ? ' (zodra er een vertrekdatum is)' : ''}`;
}

/**
 * De melding na het kiezen van een nieuwe standaard (B3): wat er met de voorbereidingen gebeurt die de standaard volgen
 * (open, zonder datum, zonder eigen keuze). Eén keer gezegd, met "Ongedaan maken".
 */
export function standaardMelding(v: Vakantie, m: TaakMoment, volgend: number, vandaag: string): string {
  if (!volgend) return `${MOMENT_REGEL_KOP} · ${MOMENT_REGEL[m]}`;
  const wie = meervoud(volgend, 'voorbereiding', 'voorbereidingen'), een = volgend === 1;
  if (m === 'alleen-vakantie') return `${wie} ${een ? 'staat' : 'staan'} alleen nog bij de vakantie`;
  const z = actueelVanaf(m, v);
  if (z === 'altijd' || (z !== null && z <= vandaag)) return `${wie} ${een ? 'staat' : 'staan'} nu in de Agenda`;
  if (z === null) return `${wie} ${een ? 'verschijnt' : 'verschijnen'} in de Agenda zodra er een vertrekdatum is`;
  return `${wie} ${een ? 'verschijnt' : 'verschijnen'} ${wanneerInAgenda(m, v, vandaag)} in de Agenda`;
}

/**
 * P7c: de stille regel in het blok Voorbereidingen en het kleine keuzepaneel (§3.2). Eén veld op de vakantie: alle
 * voorbereidingen die de standaard volgen, gaan met één tik tegelijk mee. Afwijkingen per taak kunnen in één keer terug
 * naar de standaard ("Ook op de standaard zetten").
 */
function MomentStandaard({ v, taken }: { v: Vakantie; taken: Taak[] }) {
  const app = useApp();
  const { vandaag } = app;
  const [open, zetOpen] = useState(false);
  const huidig = momentVanVakantie(v);
  const afwijkend = taken.filter(t => t.inAgenda != null);
  function kies(m: TaakMoment | null) {
    zetOpen(false);
    if (!m || m === huidig) return;
    // Wat de standaard volgt: open, zonder eigen keuze, zonder datum of met een datum na de komende 7 dagen (besluit 30 nov).
    const volgend = taken.filter(t => !t.klaar && t.inAgenda == null && (!t.datum || t.datum > plusDagen(vandaag, VANGNET_DAGEN))).length;
    app.vakantieStandaardZetten(v, m, standaardMelding(v, m, volgend, vandaag));
  }
  return (
    <>
      <button type="button" className="vak-moment" aria-expanded={open} aria-controls="vak-moment-paneel" onClick={() => zetOpen(x => !x)}>
        <span>{momentRegel(v)}</span><IcPijl className="rij-pijl" width={18} height={18} />
      </button>
      {open && (
        <div id="vak-moment-paneel" className="paneel vak-moment-paneel">
          <p className="vak-moment-kop">In Agenda en op het Overzicht</p>
          <p>Taken zonder datum verschijnen daar vanaf:</p>
          <MomentKeuze gekozen={huidig} kies={kies} label="Taken zonder datum in de Agenda vanaf" />
          <p className="vak-noot">Met een eigen datum staat een taak in de kalender op die dag; in de lijsten vanaf dit moment, en altijd in de week ervoor.</p>
          {afwijkend.length > 0 && (
            <p className="vak-afwijkend">
              <span>{meervoud(afwijkend.length, 'voorbereiding heeft', 'voorbereidingen hebben')} een eigen keuze ·</span>
              <button type="button" className="link" onClick={() => {
                zetOpen(false);
                app.takenOpStandaardZetten(afwijkend, `${meervoud(afwijkend.length, 'voorbereiding volgt', 'voorbereidingen volgen')} weer de vakantie`);
              }}>Ook op de standaard zetten</button>
            </p>
          )}
        </div>
      )}
    </>
  );
}

function Regelen({ v }: { v: Vakantie }) {
  const app = useApp();
  const { staat, vandaag } = app;
  const [taak, zetTaak] = useState('');
  const [kopen, zetKopen] = useState('');
  const [boodschap, zetBoodschap] = useState<{ b: Boodschap; k?: VakantieKoppeling } | null>(null);
  // Eén blok tegelijk open; standaard Voorbereidingen. De laatste keuze blijft bewaard (ook na wegnavigeren).
  const [openBlok, zetOpenBlok] = useState<RegelBlok | null>(() => {
    const o = leesVoorkeur('regelen');
    return o === 'boodschappen' ? 'boodschappen' : o === 'geen' ? null : 'voorbereiding';
  });
  const wisselBlok = (b: RegelBlok) => {
    const n = openBlok === b ? null : b;
    zetOpenBlok(n); zetVoorkeur('regelen', n ?? 'geen');
  };
  // Voorbereidingen: open eerst (met datum op datum), daarna wat klaar is.
  const taken = staat.items.filter(isTaak).filter(t => t.vakantieId === v.id);
  const open = taken.filter(t => !t.klaar).sort((x, y) => (x.datum ?? '9999') < (y.datum ?? '9999') ? -1 : (x.datum ?? '9999') > (y.datum ?? '9999') ? 1 : 0);
  const klaar = taken.filter(t => t.klaar);
  const voorbij = isVoorbij(v, vandaag);

  // Boodschappen: dezelfde items als op de gewone lijst (koppelingen, geen kopie). Actuele koppelingen met de stand van
  // de boodschap; afgehandelde als "gekocht" (als er voor die boodschap geen actuele is).
  const boodschappen = staat.items.filter(isBoodschap);
  const eigen = staat.koppelingen.filter(k => k.vakantieId === v.id);
  const actueel = eigen.filter(k => !k.afgehandeld);
  const rijen = [
    ...actueel.map(k => ({ k, b: boodschappen.find(b => b.id === k.boodschapId), gekocht: false })),
    ...eigen.filter(k => k.afgehandeld && !actueel.some(x => x.boodschapId === k.boodschapId))
      .filter((k, i, l) => l.findIndex(x => x.boodschapId === k.boodschapId) === i)
      .map(k => ({ k, b: boodschappen.find(b => b.id === k.boodschapId), gekocht: true })),
  ].filter((r): r is { k: VakantieKoppeling; b: Boodschap; gekocht: boolean } => !!r.b)
    .sort((x, y) => Number(x.b.afgevinkt || x.gekocht) - Number(y.b.afgevinkt || y.gekocht));
  const gekocht = rijen.filter(r => r.b.afgevinkt || r.gekocht).length;

  function voegTaakToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const titel = taak.trim().replace(/\s+/g, ' ');
    if (!titel) return;
    zetTaak('');
    taakInvoer.bewaar([titel]);
  }
  const taakInvoer = useInvoerRij(`vakantie-taak:${v.id}`, async ([titel]) => {
    const t: Taak = { id: nieuwId('t'), soort: 'taak', titel, datum: null, voor: null, klaar: false, klaarOp: null, vakantieId: v.id };
    // P7c: de melding zegt waar de taak heen gaat, zodat niemand denkt dat ze kwijt is.
    return !(await app.toevoegen([t], `${titel} staat bij de voorbereidingen${waarHeen(t)}`)).length;
  });
  const kopenInvoer = useInvoerRij(`vakantie-kopen:${v.id}`, namen => app.voegBoodschappenToe(namen, v.id));
  function voegKopenToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const namen = splitsBoodschappen(kopen);
    if (!namen.length) return;
    kopenInvoer.bewaar(namen);
    zetKopen('');
  }

  // P7c: bij een open voorbereiding zonder datum een stille regel als ze (nog) niet in de Agenda staat.
  const taakRij = (t: Taak) => <TaakRij key={t.id} t={t} extra={t.klaar ? undefined : t.datum ? dagLabel(t.datum, vandaag) : inAgendaRegel(t, v, vandaag) ?? undefined} zonderVakantie />;
  function waarHeen(t: Taak): string {
    if (taakSoort(t, [v], vandaag) !== 'vakantie-toekomst') return '';
    const m = momentVanVakantie(v);
    return m === 'alleen-vakantie' ? ' · alleen hier' : ` · in de Agenda ${wanneerInAgenda(m, v, vandaag)}`;
  }
  // Eén boodschap: hetzelfde item als op de gewone lijst; afvinken is gewoon wissel (geldt dus overal).
  const boodschapRij = ({ k, b, gekocht: afgehandeld }: { k: VakantieKoppeling; b: Boodschap; gekocht: boolean }) => {
    const aan = b.afgevinkt || afgehandeld;
    // Alle gekoppelde boodschappen staan hier, of ze nu bij "Nu te kopen" of "Later nodig" staan; de status als klein label.
    const later = !aan && !!b.later;
    return (
      <li key={k.id} className={'rij boodschap' + (aan ? ' klaar' : '')}>
        <button type="button" className="vink-knop" role="checkbox" aria-checked={aan} aria-label={b.naam}
          disabled={afgehandeld || !!b.sync} onClick={() => app.wissel(b.id)}>
          <Vinkje aan={aan} />
        </button>
        <button type="button" className="rij-open" onClick={() => zetBoodschap({ b, k: afgehandeld ? undefined : k })} aria-label={`${b.naam}${afgehandeld ? ', gekocht' : ''}. Meer`}>
          <span className="rij-inhoud">
            <span className="rij-titel">{b.naam}</span>
            <span className="rij-sub">
              {afgehandeld ? <span className="plek">gekocht</span> : !aan && <span className={'plek vak-status' + (later ? '' : ' nu')}>{later ? 'later nodig' : 'nu te kopen'}</span>}
              <SyncLabel sync={b.sync} />
            </span>
          </span>
          {!later && <IcPijl className="rij-pijl" />}
        </button>
        {later && <NuKopenKnop b={b} />}
      </li>
    );
  };
  const nogKopen = rijen.filter(r => !(r.b.afgevinkt || r.gekocht));
  const alGekocht = rijen.filter(r => r.b.afgevinkt || r.gekocht);
  const taakOpen = openBlok === 'voorbereiding';
  const kopenOpen = openBlok === 'boodschappen';

  return (
    <>
      <section className={'vak-blok' + (taakOpen ? '' : ' dicht')} aria-labelledby="h-vak-voorbereiding">
        <BlokKop id="h-vak-voorbereiding" titel="Voorbereidingen" open={taakOpen} wissel={() => wisselBlok('voorbereiding')}
          tel={taken.length ? `${klaar.length} van ${taken.length} klaar` : undefined} />
        {taken.length > 0 && <Voortgang klaar={klaar.length} totaal={taken.length} label="Voorbereidingen klaar" />}
        {taakOpen && (
          <div id="h-vak-voorbereiding-inhoud">
            <MomentStandaard v={v} taken={taken} />
            <form className="snel vak-snel" onSubmit={voegTaakToe}>
              <label className="sr-only" htmlFor="vak-taak">Voorbereiding toevoegen</label>
              <input id="vak-taak" value={taak} onChange={e => zetTaak(e.target.value)} placeholder="Voorbereiding toevoegen…" autoComplete="off" maxLength={200} />
              <button className="knop" type="submit" onClick={voegTaakToe} aria-label="Voorbereiding toevoegen"><IcPlus width={20} height={20} /></button>
            </form>
            <NietOpgeslagen invoer={taakInvoer} />
            {!taken.length && <p className="stil-tekst vak-leeg">{legeVoorbereidingTekst(momentVanVakantie(v))}</p>}
            {open.length > 0 && <ul className="lijst vak-lijst" aria-label="Open voorbereidingen">{open.map(taakRij)}</ul>}
            {taken.length > 0 && !open.length && <p className="stil-tekst vak-leeg">Alle voorbereidingen zijn klaar.</p>}
            <Afgerond aantal={klaar.length} woord="afgerond" lijstNaam="Afgeronde voorbereidingen">{klaar.map(taakRij)}</Afgerond>
          </div>
        )}
      </section>

      <section className={'vak-blok' + (kopenOpen ? '' : ' dicht')} aria-labelledby="h-vak-kopen">
        <BlokKop id="h-vak-kopen" titel={`Boodschappen voor ${v.naam}`} open={kopenOpen} wissel={() => wisselBlok('boodschappen')}
          tel={rijen.length && !voorbij ? `${gekocht} van ${rijen.length} gekocht` : undefined} />
        {!voorbij && rijen.length > 0 && <Voortgang klaar={gekocht} totaal={rijen.length} label="Boodschappen gekocht" />}
        {kopenOpen && (
          <div id="h-vak-kopen-inhoud">
            {voorbij ? (
              <p className="stil-tekst vak-leeg">Deze vakantie is voorbij.</p>
            ) : (
              <>
                <form className="snel vak-snel" onSubmit={voegKopenToe}>
                  <label className="sr-only" htmlFor="vak-kopen">Boodschap voor deze vakantie</label>
                  <input id="vak-kopen" value={kopen} onChange={e => zetKopen(e.target.value)} placeholder="Boodschap toevoegen…" autoComplete="off" maxLength={200} />
                  <button className="knop" type="submit" onClick={voegKopenToe} aria-label="Boodschap toevoegen"><IcPlus width={20} height={20} /></button>
                </form>
                <NietOpgeslagen invoer={kopenInvoer} />
                {!rijen.length && <p className="stil-tekst vak-leeg">Wat je hier toevoegt, staat ook op de gewone boodschappenlijst, met het label {v.naam}.</p>}
                {nogKopen.length > 0 && <ul className="lijst vak-lijst" aria-label={`Nog te kopen voor ${v.naam}`}>{nogKopen.map(boodschapRij)}</ul>}
                {rijen.length > 0 && !nogKopen.length && <p className="stil-tekst vak-leeg">Alles is gekocht.</p>}
                <Afgerond aantal={alGekocht.length} woord="gekocht" lijstNaam={`Gekocht voor ${v.naam}`}>{alGekocht.map(boodschapRij)}</Afgerond>
                {rijen.length > 0 && <p className="vak-noot">Dezelfde boodschappen als op de gewone lijst: afvinken in de winkel geldt ook hier.</p>}
              </>
            )}
          </div>
        )}
      </section>
      {boodschap && <VakantieBoodschapVenster b={boodschap.b} k={boodschap.k} vakantie={v} sluit={() => zetBoodschap(null)} />}
    </>
  );
}

// ---------------------------------------------------------------- Inpakken

function Inpakken({ v }: { v: Vakantie }) {
  const app = useApp();
  const { staat, huishouden, vandaag } = app;
  // Leden, Gezamenlijk en daarna de extra lijsten van deze vakantie (§20), in de volgorde van aanmaken.
  const lijstGroepen = pakGroepen(huishouden, staat.paklijsten, v.id);
  const standaard = (): PakDoel => (huishouden.leden.some(l => l.id === huishouden.ik) ? huishouden.ik : null);
  const [gekozen, zetGekozen] = useState<string>(() => leesVoorkeur(`persoon:${v.id}`) ?? doelSleutel(standaard()));
  // De bewaarde keuze bestaat niet (meer), bijvoorbeeld een verwijderde lijst: terug naar jezelf.
  const groepInfo = lijstGroepen.find(g => g.sleutel === gekozen) ?? lijstGroepen.find(g => zelfdeDoel(g.doel, standaard()))!;
  const groep = groepInfo.doel;
  const kiesGroep = (d: PakDoel) => { zetGekozen(doelSleutel(d)); zetVoorkeur(`persoon:${v.id}`, doelSleutel(d)); };
  // De persoonsknoppen staan op de telefoon op één rij die schuift (U4): de gekozen knop staat altijd in beeld. Alleen de rij
  // zelf schuift, niet de pagina.
  const personen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = personen.current, k = r?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!r || !k) return;
    const links = k.offsetLeft - r.offsetLeft;
    if (links < r.scrollLeft) r.scrollLeft = links - 16;
    else if (links + k.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollLeft = links + k.offsetWidth - r.clientWidth + 16;
  }, [groepInfo.sleutel, lijstGroepen.length]);
  const [tekst, zetTekst] = useState('');
  const [open, zetOpen] = useState<Pakitem | null>(null);
  const [venster, zetVenster] = useState<'overnemen' | 'opnieuw' | 'nieuweLijst' | 'lijst' | null>(null);
  const invoer = useRef<HTMLInputElement>(null);

  const alle = staat.pakitems.filter(p => p.vakantieId === v.id);
  const van = (d: PakDoel) => alle.filter(p => inDoel(p, d));
  const hier = van(groep);
  const nogTe = hier.filter(p => !p.ingepakt);
  const ingepakt = hier.filter(p => p.ingepakt);
  const naam = groepInfo.naam;
  const extra = groepInfo.lijst;
  // Een rustige suggestie bij een lege paklijst: de laatste vakantie waar je geweest bent. Review V-01: van een afgelopen
  // vakantie is de paklijst in de lokale modus pas bekend na openen; dus eerst openen, en de suggestie alleen tonen als
  // die paklijst er echt is (en dan met haar extra lijsten). Is hij leeg, dan blijft alleen "Overnemen van een eerdere vakantie".
  const kandidaat = !alle.length ? overneemBronnen(staat.vakanties, v.id, vandaag, id => staat.pakitems.some(p => p.vakantieId === id))[0] : undefined;
  const kandidaatId = kandidaat?.id, kandidaatVoorbij = !!kandidaat && isVoorbij(kandidaat, vandaag);
  const { vakantieOpenen, vakantieSluiten } = app;
  useEffect(() => {
    if (!kandidaatId || !kandidaatVoorbij) return;
    vakantieOpenen(kandidaatId).catch(() => {});
    return () => vakantieSluiten(kandidaatId);
  }, [kandidaatId, kandidaatVoorbij, vakantieOpenen, vakantieSluiten]);
  const bron = kandidaat && staat.pakitems.some(p => p.vakantieId === kandidaat.id) ? kandidaat : undefined;

  // Per groep: opnieuw proberen gaat naar dezelfde persoon of lijst, en het mislukte item staat alleen daar.
  const pakInvoer = useInvoerRij(`pak:${v.id}:${groepInfo.sleutel}`, ([t]) => app.pakitemToevoegen(v.id, groep, t));
  function voegToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const t = tekst.trim().replace(/\s+/g, ' ');
    if (!t) { invoer.current?.focus(); return; }
    zetTekst('');
    pakInvoer.bewaar([t]);
    invoer.current?.focus();   // snel achter elkaar invoeren (D6)
  }

  return (
    <>
      <div className="pak-personen" ref={personen} role="radiogroup" aria-label="Paklijst van">
        {lijstGroepen.map(g => {
          const lijst = van(g.doel);
          const klaar = lijst.filter(p => p.ingepakt).length;
          const aan = g.sleutel === groepInfo.sleutel;
          return (
            <button key={g.sleutel} type="button" role="radio" aria-checked={aan} className={'pak-persoon' + (aan ? ' aan' : '') + (g.lijst ? ' extra' : '')}
              onClick={() => kiesGroep(g.doel)} aria-label={`${g.naam}, ${klaar} van ${lijst.length} ingepakt`}>
              {g.kleur ? <span className="stip" style={{ background: g.kleur }} aria-hidden="true" />
                : g.lijst ? <IcLabel width={14} height={14} /> : <IcKoffer width={14} height={14} />}
              <span className="pak-persoon-naam">{g.naam}</span>
              <span className="pak-persoon-tel" aria-hidden="true">{klaar}/{lijst.length}</span>
            </button>
          );
        })}
        {/* Subtiel: zelf een lijst toevoegen ("Oma", "Paard", "Strandspullen"). Geen radio: het opent een klein venster. */}
        <button type="button" className="pak-persoon pak-nieuw" aria-label="Inpaklijst toevoegen" onClick={() => zetVenster('nieuweLijst')}>
          <IcPlus width={14} height={14} /> Inpaklijst
        </button>
      </div>

      <section className="vak-blok pak-blok" aria-label={`Paklijst van ${naam}`}>
        <div className="vak-blok-kop">
          <h2 className="pak-kop" aria-label={`${naam} · ${ingepakt.length} van ${hier.length} ingepakt`}>
            <span className="pak-kop-naam">{naam}</span><span className="pak-kop-tel">{ingepakt.length} van {hier.length} ingepakt</span>
          </h2>
          {extra && (
            <button type="button" className="icoonknop pak-lijst-meer" aria-label={`Lijst ${naam} aanpassen`} onClick={() => zetVenster('lijst')}><IcPunten /></button>
          )}
        </div>
        <Voortgang klaar={ingepakt.length} totaal={hier.length} label={`Ingepakt voor ${naam}`} />

        {bron && (
          <div className="pak-voorstel">
            <p>Begin met de paklijst van {bron.naam}?</p>
            {/* Alles, ook de extra lijsten van toen (besluit: standaard aan); kiezen kan via "Overnemen van een eerdere vakantie". */}
            <button type="button" className="knop klein" onClick={() => app.paklijstOvernemen(bron.id, v.id, 'iedereen',
              staat.paklijsten.filter(l => l.vakantieId === bron.id).map(l => l.id))}>Overnemen</button>
          </div>
        )}

        <form className="snel vak-snel" onSubmit={voegToe}>
          <label className="sr-only" htmlFor="pak-nieuw">Toevoegen voor {naam}</label>
          <input id="pak-nieuw" ref={invoer} value={tekst} onChange={e => zetTekst(e.target.value)} placeholder={`Toevoegen voor ${naam}…`}
            autoComplete="off" maxLength={100} enterKeyHint="done" />
          <button className="knop" type="submit" onClick={voegToe} aria-label={`Toevoegen voor ${naam}`}><IcPlus width={20} height={20} /></button>
        </form>
        <NietOpgeslagen invoer={pakInvoer} />

        {nogTe.length > 0
          ? <ul className="lijst vak-lijst" aria-label={`Nog in te pakken voor ${naam}`}>{nogTe.map(p => <PakRij key={p.id} p={p} openen={() => zetOpen(p)} />)}</ul>
          : <p className="stil-tekst vak-leeg">{hier.length ? `Alles van ${naam} is ingepakt.` : `Nog niets voor ${naam}.`}</p>}

        <Afgerond key={groepInfo.sleutel} aantal={ingepakt.length} woord="ingepakt" lijstNaam={`Ingepakt voor ${naam}`}>
          {ingepakt.map(p => <PakRij key={p.id} p={p} openen={() => zetOpen(p)} />)}
        </Afgerond>
      </section>

      <div className="pak-meer">
        <button type="button" className="knop stil" onClick={() => zetVenster('overnemen')}>Overnemen van een eerdere vakantie</button>
        <button type="button" className="knop stil" onClick={() => zetVenster('opnieuw')}>Afvinken opnieuw beginnen</button>
      </div>

      {open && <PakitemVenster p={open} sluit={() => zetOpen(null)} />}
      {venster === 'overnemen' && <OvernemenVenster naar={v} sluit={() => zetVenster(null)} />}
      {venster === 'opnieuw' && <OpnieuwVenster vakantie={v} groep={groep} sluit={() => zetVenster(null)} />}
      {venster === 'nieuweLijst' && <PaklijstVenster vakantie={v} gemaakt={id => kiesGroep({ lijst: id })} sluit={() => zetVenster(null)} />}
      {venster === 'lijst' && extra && (
        <PaklijstVenster vakantie={v} bestaand={extra} aantal={hier.length} sluit={() => zetVenster(null)} />
      )}
    </>
  );
}

/** Eén pakitem: tik op het rondje = afvinken; tik op de tekst = aanpassen; naar links vegen = verwijderen. */
function PakRij({ p, openen }: { p: Pakitem; openen: () => void }) {
  const app = useApp();
  const [dx, zetDx] = useState(0);
  // De afstand staat ook in de ref: bij loslaten telt de echte afstand, ook als het scherm nog niet bijgewerkt is.
  const begin = useRef<{ x: number; y: number; vegen: boolean; dx: number } | null>(null);
  const opStart = (e: TouchEvent) => { const t = e.touches[0]; begin.current = { x: t.clientX, y: t.clientY, vegen: false, dx: 0 }; };
  const opBeweeg = (e: TouchEvent) => {
    const b = begin.current; if (!b) return;
    const t = e.touches[0]; const x = t.clientX - b.x, y = t.clientY - b.y;
    if (!b.vegen && Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.5) b.vegen = true;
    if (b.vegen) { b.dx = Math.min(0, x); zetDx(b.dx); }
  };
  const opEinde = () => {
    const weg = !!begin.current?.vegen && begin.current.dx < -90;
    begin.current = null; zetDx(0);
    if (weg) app.pakitemVerwijderen(p);
  };
  return (
    <li className={'rij pakitem' + (p.ingepakt ? ' klaar' : '')} style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      onTouchStart={opStart} onTouchMove={opBeweeg} onTouchEnd={opEinde} onTouchCancel={() => { begin.current = null; zetDx(0); }}>
      <button type="button" className="vink-knop" role="checkbox" aria-checked={p.ingepakt} aria-label={p.naam} disabled={!!p.sync}
        onClick={() => app.pakitemWissel(p)}>
        <Vinkje aan={p.ingepakt} />
      </button>
      <button type="button" className="rij-open" onClick={openen} aria-label={`${p.naam} aanpassen`}>
        <span className="rij-inhoud">
          <span className="rij-titel">{p.naam}</span>
          {p.sync && <span className="rij-sub"><SyncLabel sync={p.sync} /></span>}
        </span>
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- Notities

function Notities({ v }: { v: Vakantie }) {
  const app = useApp();
  const [tekst, zetTekst] = useState(v.notities ?? '');
  const laatst = useRef(v.notities ?? '');
  const [bewaard, zetBewaard] = useState(true);
  const bewaar = () => {
    const t = tekst.trim() ? tekst : '';
    if (t === laatst.current) { zetBewaard(true); return; }
    laatst.current = t;
    app.vakantieBijwerken({ ...v, notities: t || undefined });
    zetBewaard(true);
  };
  // Na even niets typen vanzelf bewaren; bij weggaan ook.
  useEffect(() => {
    const t = window.setTimeout(bewaar, 1200);
    return () => window.clearTimeout(t);
  });
  return (
    <section className="vak-blok vak-notitieblok" aria-labelledby="h-vak-notities">
      <div className="vak-blok-kop">
        <h2 id="h-vak-notities">Notities</h2>
        <span className="vak-blok-tel" aria-live="polite">{bewaard ? 'Bewaard' : 'Wordt bewaard…'}</span>
      </div>
      <label className="sr-only" htmlFor="vak-notities">Notities voor {v.naam}</label>
      <textarea id="vak-notities" className="vak-notities" value={tekst} maxLength={4000} rows={10}
        placeholder="Adres, inchecktijd, reserveringsnummer, telefoonnummer van de camping…"
        onChange={e => { zetTekst(e.target.value); zetBewaard(false); }} onBlur={bewaar} />
      <p className="vak-noot">Iedereen in het huishouden ziet deze notities. Ze worden vanzelf bewaard.</p>
    </section>
  );
}

/** Voor Meer: één rij naar Vakanties, met de eerstvolgende of lopende vakantie. */
export function VakantiesRij() {
  const { staat, vandaag, openVakantie } = useApp();
  const { nu, komend } = groepen(staat.vakanties, vandaag);
  const eerst = nu[0] ?? komend.find(v => v.vertrek);
  const a = eerst ? aftelling(eerst, vandaag) : null;
  const sub = eerst && a ? `${eerst.naam} · ${a.toLowerCase()}` : 'Paklijsten en voorbereidingen';
  return (
    <section aria-label="Vakanties" className="blok meer-vakanties">
      <ul className="lijst">
        <li className="rij">
          <button type="button" className="rij-knop" onClick={() => openVakantie(null)} aria-label={`Vakanties: ${sub}`}>
            <span className="lid-avatar vak-icoon" aria-hidden="true"><IcKoffer width={20} height={20} /></span>
            <span className="rij-inhoud">
              <span className="rij-titel">Vakanties</span>
              <span className="rij-sub"><span className="plek">{sub}</span></span>
            </span>
            <IcPijl className="rij-pijl" />
          </button>
        </li>
      </ul>
    </section>
  );
}
