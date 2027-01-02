// Boodschappen Designlab (goedgekeurd door Bas, 30 december 2026): A Winkelroute, B Nu & later, C Overzicht en D Mijn
// boodschappen. Dezelfde lijst, dezelfde rij en hetzelfde vinkje als in screens/Boodschappen.tsx; alleen de opbouw verschilt.
import { useRef, useState, type ReactNode } from 'react';
import { CategorieIcoon } from '../../components/CategorieIcoon';
import { IcBoodschappen, IcKlok, IcPijl, IcSchuiven, IcVink } from '../../components/Iconen';
import { Leeg } from '../../components/Leeg';
import { MijnBoodschappenVenster } from '../../components/MijnBoodschappenVenster';
import type { MijnVorm } from '../../lib/boodschappen-vorm';
import { categorie, categorieNaam, perCategorie, type CategorieSleutel } from '../../lib/categorie';
import { useApp } from '../../lib/context';
import type { Boodschap } from '../../lib/types';
import type { BoodschappenVorm } from '../../lib/uiterlijk';

export type Tab = 'nu' | 'later' | 'klaar';
const TABS: { id: Tab; naam: string }[] = [{ id: 'nu', naam: 'Nu nodig' }, { id: 'later', naam: 'Voor later' }, { id: 'klaar', naam: 'Gehaald' }];
const producten = (n: number) => `${n} ${n === 1 ? 'product' : 'producten'}`;

export interface VormProps {
  open: Boodschap[]; later: Boodschap[]; klaar: Boodschap[];
  rij: (b: Boodschap, sub?: string) => ReactNode;
  tab: Tab; zetTab: (t: Tab) => void;
  /** Het invoerveld; met keuze: ook of het voor later is (waar geen tabbladen zijn). */
  veld: (keuze: boolean) => ReactNode;
  /** Mandje leegmaken. */
  leegmaken: ReactNode;
  naarWinkel: () => void;
}

/** Hoe ver je bent in de winkel. Zonder boodschappen is er niets te tonen. */
export function Winkelstand({ open, klaar, titel }: { open: number; klaar: number; titel: string }) {
  const totaal = open + klaar;
  if (!totaal) return null;
  return (
    <div className="dag-eerst bv-stand">
      <span className="dag-eerst-label"><IcBoodschappen width={18} height={18} />{titel}</span>
      <span className="dag-eerst-titel">{open ? `${open} nog te halen` : 'Alles gehaald'}</span>
      <span className="dag-eerst-sub">{klaar} van {totaal} gehaald</span>
      <span className="tv-balk" aria-hidden="true"><span style={{ width: `${(100 * klaar) / totaal}%` }} /></span>
    </div>
  );
}

function Tabs({ open, later, klaar, tab, zetTab }: VormProps) {
  const n = { nu: open.length, later: later.length, klaar: klaar.length };
  return (
    <div className="segment boodschap-lijsten bv-tabs" role="group" aria-label="Welke lijst">
      {TABS.map(t => (
        <button key={t.id} type="button" className={'segment-knop' + (tab === t.id ? ' aan' : '')} aria-pressed={tab === t.id} onClick={() => zetTab(t.id)}>
          {t.naam} <span className="teller">{n[t.id]}</span>
        </button>
      ))}
    </div>
  );
}

const NietsNu = () => <Leeg icoon={<IcBoodschappen width={26} height={26} />} titel="Niets meer nodig" tekst="Schiet je iets te binnen? Zet het op de lijst." />;
const NietsLater = () => <Leeg icoon={<IcKlok width={26} height={26} />} titel="Niets voor later" tekst="Zet hier wat je pas later nodig hebt, bijvoorbeeld voor een vakantie." />;
const NietsKlaar = () => <Leeg icoon={<IcVink width={26} height={26} />} titel="Nog niets gehaald" tekst="Wat je afvinkt, komt hier te staan." />;

type Rij = VormProps['rij'];
interface GroepProps { items: Boodschap[]; volgorde?: readonly CategorieSleutel[]; rij: Rij }

function Kaarten({ items, volgorde, rij }: GroepProps) {
  return perCategorie(items, volgorde).map(({ categorie: c, items: l }) => (
    <section key={c.sleutel} className="bv-kaart" aria-label={c.naam}>
      <h3><CategorieIcoon c={c.sleutel} /><span>{c.naam}</span><small>{l.length}</small></h3>
      <ul className="lijst">{l.map(b => rij(b))}</ul>
    </section>
  ));
}

function Compact({ items, volgorde, rij }: GroepProps) {
  return perCategorie(items, volgorde).map(({ categorie: c, items: l }) => (
    <section key={c.sleutel} className="categorie" aria-label={c.naam}>
      <h3 className="categorie-kop">{c.naam}</h3>
      <ul className="lijst">{l.map(b => rij(b))}</ul>
    </section>
  ));
}

/** Een tegel per categorie; een tik toont de producten eronder. Na het laatste vinkje verdwijnt de tegel vanzelf. */
function Tegels({ items, volgorde, rij }: GroepProps) {
  const [gekozen, zetGekozen] = useState<CategorieSleutel | null>(null);
  return (
    <div className="bv-tegels">
      {perCategorie(items, volgorde).flatMap(({ categorie: c, items: l }) => [
        <button key={c.sleutel} type="button" className="bv-tegel" aria-expanded={gekozen === c.sleutel} onClick={() => zetGekozen(gekozen === c.sleutel ? null : c.sleutel)}>
          <CategorieIcoon c={c.sleutel} /><b>{c.naam}</b><small>{producten(l.length)}</small>
        </button>,
        gekozen === c.sleutel && <ul key={c.sleutel + '-lijst'} className="lijst" aria-label={c.naam}>{l.map(b => rij(b))}</ul>,
      ])}
    </div>
  );
}
const GROEPEN: Record<MijnVorm, (p: GroepProps) => ReactNode> = { compact: Compact, kaarten: Kaarten, tegels: Tegels };

function Sectie({ titel, items, rij, sub, uitleg, actie, volgorde }: GroepProps & { titel: string; sub?: boolean; uitleg?: string; actie?: ReactNode }) {
  return (
    <section className={'dag-sectie' + (titel === 'Voor later' ? ' later' : '')} aria-label={titel}>
      <div className="dag-sectie-kop"><h2>{titel}</h2>{actie ?? <small>{producten(items.length)}</small>}</div>
      {uitleg && <p className="stil-tekst later-uitleg">{uitleg}</p>}
      <ul className="lijst" aria-label={titel}>{perCategorie(items, volgorde).flatMap(g => g.items).map(b => rij(b, sub ? categorieNaam(categorie(b.naam)) : undefined))}</ul>
    </section>
  );
}
const LATER_UITLEG = 'Handig om te bewaren, nog niet kopen.';

/** De tabbladen Voor later en Gehaald, gelijk in A en C. */
function AndereTab({ tab, later, klaar, rij, leegmaken }: VormProps) {
  if (tab === 'later') return later.length ? <Sectie titel="Voor later" items={later} rij={rij} sub uitleg={LATER_UITLEG} /> : <NietsLater />;
  return klaar.length ? <Sectie titel="Gehaald" items={klaar} rij={rij} actie={leegmaken} /> : <NietsKlaar />;
}

function Route(p: VormProps) {
  return (
    <>
      {p.veld(false)}
      <Winkelstand open={p.open.length} klaar={p.klaar.length} titel="In de winkel" />
      <Tabs {...p} />
      {p.tab !== 'nu' ? <AndereTab {...p} /> : p.open.length ? <Kaarten items={p.open} rij={p.rij} /> : <NietsNu />}
    </>
  );
}

function NuEnLater({ open, later, klaar, rij, veld, leegmaken, naarWinkel }: VormProps) {
  const bijLater = useRef<HTMLDivElement>(null);
  return (
    <>
      {veld(true)}
      {open.length > 0 ? (
        <div className="bv-winkel">
          <span className="bv-tas" aria-hidden="true"><IcBoodschappen width={22} height={22} /></span>
          <span className="dag-tekst"><b>{producten(open.length)} nodig</b><small>Klaar om te winkelen?</small></span>
          <button type="button" className="knop" onClick={naarWinkel}>Start<span className="sr-only"> de winkelmodus</span></button>
        </div>
      ) : <NietsNu />}
      {later.length > 0 && open.length > 0 && (
        <button type="button" className="bv-balk" onClick={() => { bijLater.current?.scrollIntoView({ block: 'start' }); bijLater.current?.focus({ preventScroll: true }); }}>
          <IcKlok width={18} height={18} /><span>{producten(later.length)} voor later</span><IcPijl width={16} height={16} />
        </button>
      )}
      {open.length > 0 && <Sectie titel="Nu nodig" items={open} rij={rij} sub />}
      {later.length > 0 && <div ref={bijLater} tabIndex={-1} className="bv-later"><Sectie titel="Voor later" items={later} rij={rij} sub uitleg={LATER_UITLEG} /></div>}
      {klaar.length > 0 && <Sectie titel="Gehaald" items={klaar} rij={rij} actie={leegmaken} />}
    </>
  );
}

function Overzicht(p: VormProps) {
  const [alles, zetAlles] = useState(false);
  const { open, later, rij, tab, zetTab } = p;
  return (
    <>
      {p.veld(false)}
      <Tabs {...p} />
      {tab !== 'nu' ? <AndereTab {...p} /> : !open.length ? <NietsNu /> : (
        <section className="dag-sectie" aria-label="Categorieën">
          <div className="dag-sectie-kop"><h2>Categorieën</h2><small>{producten(open.length)}</small></div>
          {alles ? <Kaarten items={open} rij={rij} /> : <Tegels items={open} rij={rij} />}
          <button type="button" className="bv-balk" onClick={() => zetAlles(!alles)}>
            <IcBoodschappen width={18} height={18} /><span>{alles ? 'Terug naar de tegels' : open.length === 1 ? 'Bekijk het product' : `Bekijk alle ${producten(open.length)}`}</span><IcPijl width={16} height={16} />
          </button>
        </section>
      )}
      {tab === 'nu' && later.length > 0 && <button type="button" className="dag-link" onClick={() => zetTab('later')}>{producten(later.length)} voor later</button>}
    </>
  );
}

/** Een onderdeel dat je hebt verborgen, blijft met één tik te bekijken (besluit 19). */
function Verborgen({ tekst, children }: { tekst: string; children: ReactNode }) {
  const [open, zetOpen] = useState(false);
  return (
    <div className="dag-klaar">
      <button type="button" aria-expanded={open} onClick={() => zetOpen(!open)}><span>{tekst}</span><IcPijl className={'dag-pijl' + (open ? ' open' : '')} /></button>
      {open && children}
    </div>
  );
}

function Mijn({ open, later, klaar, rij, veld, leegmaken }: VormProps) {
  const { uiterlijk, huishouden, lid } = useApp();
  const [aanpassen, zetAanpassen] = useState(false);
  const m = uiterlijk!.uiterlijk.mijnBoodschappen, naam = lid(huishouden.ik)?.naam;
  const Groepen = GROEPEN[m.vorm];
  const nu = open.length > 0 ? (
    <section key="nu" className="dag-sectie" aria-label="Nu nodig">
      <div className="dag-sectie-kop"><h2>Nu nodig</h2><small>{producten(open.length)}</small></div>
      <Groepen items={open} volgorde={m.volgorde} rij={rij} />
    </section>
  ) : <NietsNu key="nu" />;
  const straks = later.length > 0 && m.later && <Sectie key="later" titel="Voor later" items={later} volgorde={m.volgorde} rij={rij} uitleg={LATER_UITLEG} />;
  const gehaald = <Sectie titel="Gehaald" items={klaar} volgorde={m.volgorde} rij={rij} actie={leegmaken} />;
  return (
    <div className={`bv-mijn vorm-${m.vorm}`}>
      <div className="mijn-kop">
        <h2>{naam ? `${naam} · Mijn boodschappen` : 'Mijn boodschappen'}</h2>
        <button type="button" className="mijn-aanpassen" aria-haspopup="dialog" onClick={() => zetAanpassen(true)}><IcSchuiven width={17} height={17} />Aanpassen</button>
      </div>
      {m.snel && veld(true)}
      {m.voortgang && <Winkelstand open={open.length} klaar={klaar.length} titel="Winkelvoortgang" />}
      {m.laterEerst ? [straks, nu] : [nu, straks]}
      {m.gehaald && klaar.length > 0 && gehaald}
      {!m.later && later.length > 0 && <Verborgen tekst={`${producten(later.length)} voor later`}><Sectie titel="Voor later" items={later} volgorde={m.volgorde} rij={rij} uitleg={LATER_UITLEG} /></Verborgen>}
      {!m.gehaald && klaar.length > 0 && <Verborgen tekst={`${producten(klaar.length)} gehaald`}>{gehaald}</Verborgen>}
      {aanpassen && <MijnBoodschappenVenster m={m} zet={mijnBoodschappen => uiterlijk!.zet({ mijnBoodschappen })} sluit={() => zetAanpassen(false)} />}
    </div>
  );
}

const VORMEN = { route: Route, nulater: NuEnLater, overzicht: Overzicht, mijn: Mijn };
export function BoodschappenVormScherm({ vorm, ...p }: VormProps & { vorm: Exclude<BoodschappenVorm, 'zelf'> }) {
  const Vorm = VORMEN[vorm];
  return <Vorm {...p} />;
}
