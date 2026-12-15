// Notities (besluit 22, docs/thuisplanner-notities-voorstel.md): het overzicht, één notitie, en de ingangen op andere
// schermen. Een notitie is overal dezelfde: koppelen maakt nooit een kopie, en een regel wordt nooit een taak of boodschap.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '../lib/context';
import { IcLinks, IcNotitie, IcPijl, IcPin, IcPlus, IcPunten, IcSlot, IcSluit } from '../components/Iconen';
import { Vinkje } from '../components/Rijen';
import { Venster } from '../components/Venster';
import { SyncLabel } from '../components/Lokaal';
import {
  aantalOpen, gekoppeldAan, HINT, MAX_REGEL, MAX_REGELS, MAX_TEKST, MAX_TITEL, notitiesAan, regelsVan, samenvatting,
  sleutel, sorteerNotities, splitRegels, zelfdeDoel, overnemen } from '../lib/notitie';
import type { Notitie, NotitieDoel, NotitieRegel } from '../lib/types';

/** Vanaf zoveel notities komt er een zoekveld. */
const ZOEKEN_VANAF = 8;
const DAG_MS = 86_400_000;

export function Notities() {
  const app = useApp();
  const n = app.notitie ? app.staat.notities.find(x => x.id === app.notitie && !x.verwijderdOp) : undefined;
  if (n) return <NotitiePagina key={n.id} n={n} />;
  return <NotitieLijst nietGevonden={!!app.notitie} />;
}

// ---------------------------------------------------------------- Overzicht

function NotitieRij({ n }: { n: Notitie }) {
  const { staat, openNotitie } = useApp();
  const sub = samenvatting(n, staat.notitieRegels);
  const prive = n.zichtbaarheid === 'prive';
  return (
    <li className="rij">
      <button type="button" className="rij-knop" onClick={() => openNotitie(n.id)}
        aria-label={[n.titel, sub, prive ? 'alleen voor jou' : null, 'Openen'].filter(Boolean).join(', ')}>
        <span className="rij-inhoud">
          <span className="rij-titel">{n.titel}</span>
          {(sub || n.sync) && <span className="rij-sub"><span className="plek notitie-kort">{sub}</span><SyncLabel sync={n.sync} /></span>}
        </span>
        {prive && <IcSlot className="rij-slot" />}
        <IcPijl className="rij-pijl" />
      </button>
    </li>
  );
}

function NotitieLijst({ nietGevonden }: { nietGevonden: boolean }) {
  const app = useApp();
  const { staat, gaNaar } = app;
  const [nieuw, zetNieuw] = useState(false);
  const [zoek, zetZoek] = useState('');
  const [toonWeg, zetToonWeg] = useState(false);
  const alle = sorteerNotities(staat.notities);
  const z = sleutel(zoek);
  const gevonden = !z ? alle : alle.filter(n => [n.titel, n.tekst, ...regelsVan(staat.notitieRegels, n.id).map(r => r.naam)].some(x => sleutel(x).includes(z)));
  const vast = gevonden.filter(n => n.vastgepind);
  const overig = gevonden.filter(n => !n.vastgepind);
  const grens = new Date(Date.now() - 30 * DAG_MS).toISOString();
  // Alleen de eigenaar en het huishouden zien wat zij al mochten zien (RLS); hier alleen wat nog terug te zetten is.
  const weg = staat.notities.filter(n => n.verwijderdOp && n.verwijderdOp > grens);
  const groep = (naam: string, id: string, lijst: Notitie[]) => lijst.length > 0 && (
    <section aria-labelledby={id}>
      <h2 id={id} className="sectie-kop">{naam}</h2>
      <ul className="lijst">{lijst.map(n => <NotitieRij key={n.id} n={n} />)}</ul>
    </section>
  );
  return (
    <div className="scherm notities">
      <header className="kop">
        <button type="button" className="terug-link" onClick={() => gaNaar('meer')}><IcLinks width={18} height={18} /> Meer</button>
        <div className="kop-regel">
          <h1>Notities</h1>
          {alle.length > 0 && <button type="button" className="icoonknop vak-plus" aria-label="Nieuwe notitie" onClick={() => zetNieuw(true)}><IcPlus /></button>}
        </div>
      </header>
      {nietGevonden && <p className="stil-tekst vak-weg" role="status">Die notitie bestaat niet (meer).</p>}
      {alle.length >= ZOEKEN_VANAF && (
        <div className="snel">
          <label className="sr-only" htmlFor="notitie-zoek">Zoeken in notities</label>
          <input id="notitie-zoek" type="search" value={zoek} onChange={e => zetZoek(e.target.value)} placeholder="Zoeken…" autoComplete="off" />
        </div>
      )}
      {!alle.length ? (
        <section className="rust" aria-label="Nog geen notities">
          <p className="rust-titel">Nog geen notities.</p>
          <p className="rust-tekst">Een lijstje voor de bouwmarkt, cadeau-ideeën of iets om te onthouden.</p>
          <button type="button" className="knop vak-eerste" onClick={() => zetNieuw(true)}>Notitie maken</button>
        </section>
      ) : (
        <>
          {groep('Vastgepind', 'h-notitie-vast', vast)}
          {groep(vast.length ? 'Overig' : 'Alle', 'h-notitie-overig', overig)}
          {!gevonden.length && <p className="stil-tekst">Niets gevonden.</p>}
        </>
      )}
      {weg.length > 0 && (
        <section className="afgerond">
          <button type="button" className="link afgerond-knop" aria-expanded={toonWeg} onClick={() => zetToonWeg(x => !x)}>
            Onlangs verwijderd ({weg.length}) {toonWeg ? '· verbergen' : '· tonen'}
          </button>
          {toonWeg && (
            <ul className="lijst" aria-label="Onlangs verwijderd">
              {weg.map(n => (
                <li key={n.id} className="rij notitie-weg">
                  <span className="rij-titel">{n.titel}</span>
                  <button type="button" className="tekstknop" onClick={() => app.notitieTerugzetten(n)} aria-label={`${n.titel} terugzetten`}>Terugzetten</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {nieuw && <NieuweNotitieVenster sluit={() => zetNieuw(false)} />}
    </div>
  );
}

function Zichtbaarheid({ waarde, kies }: { waarde: Notitie['zichtbaarheid']; kies: (w: Notitie['zichtbaarheid']) => void }) {
  const keuze = (w: Notitie['zichtbaarheid'], naam: string) => (
    <button type="button" className={'keuze' + (waarde === w ? ' aan' : '')} aria-pressed={waarde === w} onClick={() => kies(w)}>{naam}</button>
  );
  return (
    <div className="keuzes notitie-zicht" role="group" aria-label="Zichtbaar voor">
      <span className="veld-label">Zichtbaar voor:</span>
      {keuze('huishouden', 'Huishouden')}
      {keuze('prive', 'Alleen ik')}
    </div>
  );
}

export function NieuweNotitieVenster({ sluit, doel }: { sluit: () => void; doel?: NotitieDoel }) {
  const app = useApp();
  const [titel, zetTitel] = useState('');
  const [zicht, zetZicht] = useState<Notitie['zichtbaarheid']>('huishouden');
  const [bezig, zetBezig] = useState(false);
  async function maak(e: { preventDefault(): void }) {
    e.preventDefault();
    const t = titel.trim().replace(/\s+/g, ' ');
    if (!t || bezig) return;
    zetBezig(true);
    const id = await app.notitieToevoegen({ titel: t, zichtbaarheid: zicht, doel });
    zetBezig(false);
    if (!id) return; // niet opgeslagen: de invoer blijft staan
    sluit();
    app.openNotitie(id);
  }
  return (
    <Venster titel="Nieuwe notitie" sluit={sluit}>
      <form onSubmit={maak}>
        <label className="veld">
          <span className="veld-label">Titel</span>
          <input autoFocus value={titel} onChange={e => zetTitel(e.target.value)} maxLength={MAX_TITEL} autoComplete="off" />
        </label>
        <div className="veld"><Zichtbaarheid waarde={zicht} kies={zetZicht} /></div>
        <p className="veld-hulp">{HINT}</p>
        <button type="submit" className="knop breed" onClick={maak} disabled={!titel.trim() || bezig}>Notitie maken</button>
      </form>
    </Venster>
  );
}

// ---------------------------------------------------------------- Eén notitie

/**
 * Titel en tekst bewaren zichzelf. Een wijziging van iemand anders wordt nooit stil overschreven: dan houdt je eigen
 * tekst stand en kies je zelf.
 */
function useAutoBewaren(n: Notitie) {
  const app = useApp();
  // Een concept dat niet kon worden bewaard toen je wegging, komt terug met zijn herstelknoppen.
  const bewaarde = app.notitieGeheugen.concepten.get(n.id);
  const [concept, zetConcept] = useState(bewaarde?.concept ?? { titel: n.titel, tekst: n.tekst, zichtbaarheid: n.zichtbaarheid });
  const [status, zetStatus] = useState<'bewaard' | 'wacht' | 'conflict' | 'fout'>(bewaarde?.status ?? 'bewaard');
  const [bewaard, zetBewaard] = useState(0);   // telt geslaagde opslagacties
  const s = useRef({ concept, versie: bewaarde ? bewaarde.versie : n.versie, n, app, vuil: !!bewaarde, bezig: false, geblokkeerd: !!bewaarde });
  s.current.n = n;
  s.current.app = app;

  const bewaar = useRef(async () => {
    const r = s.current;
    if (!r.vuil || r.bezig || r.geblokkeerd) return;
    const nu = { ...r.concept, titel: r.concept.titel.trim().replace(/\s+/g, ' ') || r.n.titel };
    r.bezig = true;
    r.vuil = false;
    const uit = await r.app.notitieBijwerken({ ...r.n, ...nu, versie: r.versie });
    r.bezig = false;
    if (uit.uitkomst === 'ok') {
      r.versie = uit.versie ?? r.versie;
      zetBewaard(x => x + 1);
      if (!r.vuil) r.app.notitieGeheugen.concepten.delete(r.n.id);
      if (r.vuil) void bewaar.current();
      else zetStatus('bewaard');
    } else {
      r.vuil = true;
      r.geblokkeerd = true;
      const st = uit.uitkomst === 'conflict' ? 'conflict' : 'fout';
      // Ook als het scherm intussen is verlaten: het concept blijft bewaard buiten de editor.
      r.app.notitieGeheugen.concepten.set(r.n.id, { concept: r.concept, versie: r.versie, status: st });
      zetStatus(st);
    }
  });

  function wijzig(deel: Partial<typeof concept>) {
    const r = s.current;
    r.concept = { ...r.concept, ...deel };
    r.vuil = true;
    zetConcept(r.concept);
    if (!r.geblokkeerd) zetStatus('wacht');
  }

  // Na even niets typen vanzelf bewaren; bij weggaan ook.
  useEffect(() => {
    const t = window.setTimeout(() => void bewaar.current(), 1000);
    return () => window.clearTimeout(t);
  }, [concept]);
  useEffect(() => () => { void bewaar.current(); }, []);

  // Iemand anders wijzigde de notitie terwijl hier niets openstaat: overnemen. Ook na een eigen opslagactie, want de
  // wijziging van een ander kan al binnen zijn gekomen terwijl het eigen antwoord nog onderweg was.
  useEffect(() => {
    const r = s.current;
    if (r.vuil || r.bezig || !overnemen(r.concept, r.versie, n)) return;
    r.versie = n.versie;
    r.concept = { titel: n.titel, tekst: n.tekst, zichtbaarheid: n.zichtbaarheid };
    zetConcept(r.concept);
  }, [n.versie, n.titel, n.tekst, n.zichtbaarheid, bewaard]);

  return {
    concept, status, wijzig,
    bewaarNu: () => void bewaar.current(),
    mijnBewaren: () => {
      const r = s.current;
      // Alleen na een conflict bouwt je tekst voort op de nieuwste versie; na een fout blijft de oude versie, zodat een
      // wijziging van een ander niet stil wordt overschreven.
      if (status === 'conflict') r.versie = r.n.versie;
      r.geblokkeerd = false;
      zetStatus('wacht');
      void bewaar.current();
    },
    andereTonen: () => {
      const r = s.current;
      r.versie = r.n.versie;
      r.concept = { titel: r.n.titel, tekst: r.n.tekst, zichtbaarheid: r.n.zichtbaarheid };
      r.app.notitieGeheugen.concepten.delete(r.n.id);
      r.vuil = false;
      r.geblokkeerd = false;
      zetConcept(r.concept);
      zetStatus('bewaard');
    },
  };
}

function RegelRij({ r }: { r: NotitieRegel }) {
  const app = useApp();
  const [bewerk, zetBewerk] = useState<string | null>(null);
  const klaar = () => {
    const t = bewerk?.trim().replace(/\s+/g, ' ');
    if (t && t !== r.naam) app.notitieRegelHernoemen(r, t);
    zetBewerk(null);
  };
  return (
    <li className={'rij' + (r.afgevinkt ? ' klaar' : '')}>
      <button type="button" className="vink-knop" onClick={() => app.notitieRegelWissel(r)} aria-pressed={r.afgevinkt}
        aria-label={r.afgevinkt ? `${r.naam} weer openzetten` : `${r.naam} afvinken`}>
        <Vinkje aan={r.afgevinkt} />
      </button>
      {bewerk === null ? (
        <button type="button" className="rij-open" onClick={() => zetBewerk(r.naam)} aria-label={`${r.naam} aanpassen`}>
          <span className="rij-inhoud"><span className="rij-titel">{r.naam}</span><SyncLabel sync={r.sync} /></span>
        </button>
      ) : (
        <form className="notitie-regel-bewerk" onSubmit={e => { e.preventDefault(); klaar(); }}>
          <input autoFocus value={bewerk} maxLength={MAX_REGEL} aria-label="Regel aanpassen"
            onChange={e => zetBewerk(e.target.value)} onBlur={klaar} onKeyDown={e => { if (e.key === 'Escape') zetBewerk(null); }} />
          <button type="button" className="icoonknop klein" aria-label={`${r.naam} verwijderen`}
            onMouseDown={e => e.preventDefault()} onClick={() => { zetBewerk(null); app.notitieRegelVerwijderen(r); }}><IcSluit /></button>
        </form>
      )}
    </li>
  );
}

function Regels({ n }: { n: Notitie }) {
  const app = useApp();
  const regels = regelsVan(app.staat.notitieRegels, n.id);
  const open = regels.filter(r => !r.afgevinkt);
  const klaar = regels.filter(r => r.afgevinkt);
  // Regels die niet zijn toegevoegd terwijl je wegging, komen terug in het invoerveld.
  const [tekst, zetTekst] = useState(() => app.notitieGeheugen.regels.get(n.id) ?? '');
  const aan = useRef(true);
  useEffect(() => {
    app.notitieGeheugen.regels.delete(n.id);
    return () => { aan.current = false; };
  }, [app.notitieGeheugen, n.id]);
  const [dubbel, zetDubbel] = useState<string[] | null>(null);
  const [toonKlaar, zetToonKlaar] = useState(false);
  const veld = useRef<HTMLInputElement>(null);

  async function voeg(namen: string[]) {
    const stond = tekst;
    zetDubbel(null);
    zetTekst('');
    veld.current?.focus();
    if (await app.notitieRegelsToevoegen(n.id, namen)) return;
    // Mislukt: de invoer komt terug, vóór wat je intussen typte (dat blijft staan). Je bent al weg? Dan bewaart het geheugen haar.
    if (aan.current) zetTekst(nu => (nu.trim() ? `${stond}, ${nu}` : stond));
    else app.notitieGeheugen.regels.set(n.id, stond);
  }
  function indienen(e: FormEvent | { preventDefault(): void }) {
    e.preventDefault();
    const namen = splitRegels(tekst);
    if (!namen.length) return;
    if (regels.length + namen.length > MAX_REGELS) { app.meld(`Een notitie heeft hoogstens ${MAX_REGELS} regels.`); return; }
    const al = new Set(regels.map(r => sleutel(r.naam)));
    const dubbelen = namen.filter(x => al.has(sleutel(x)));
    if (dubbelen.length) { zetDubbel(namen); return; }
    void voeg(namen);
  }
  const al = new Set(regels.map(r => sleutel(r.naam)));

  return (
    <section aria-labelledby="h-regels" className="notitie-regels">
      <h2 id="h-regels" className="sectie-kop">Open <span className="teller">{open.length}</span></h2>
      {open.length > 0 && <ul className="lijst">{open.map(r => <RegelRij key={r.id} r={r} />)}</ul>}
      <form className="snel" onSubmit={indienen}>
        <label className="sr-only" htmlFor="notitie-regel">Regel toevoegen</label>
        <input id="notitie-regel" ref={veld} value={tekst} onChange={e => { zetTekst(e.target.value); zetDubbel(null); }}
          onPaste={e => {
            const geplakt = e.clipboardData.getData('text');
            // Een geplakte lijst: elke regel apart (een gewoon invoerveld zou de nieuwe regels weggooien).
            if (geplakt.includes('\n')) { e.preventDefault(); zetTekst((tekst ? `${tekst}, ` : '') + splitRegels(geplakt).join(', ')); }
          }}
          placeholder="Regel toevoegen…" autoComplete="off" maxLength={2000} />
        <button className="knop" type="submit" onClick={indienen} aria-label="Regel toevoegen"><IcPlus width={20} height={20} /></button>
      </form>
      {dubbel && (
        <div className="notitie-dubbel" role="alert">
          <p>‘{dubbel.find(x => al.has(sleutel(x)))}’ staat er al. Toch toevoegen?</p>
          <button type="button" className="knop klein" onClick={() => void voeg(dubbel)}>Toch toevoegen</button>
          <button type="button" className="knop klein stil" onClick={() => { zetDubbel(null); veld.current?.focus(); }}>Niet</button>
        </div>
      )}
      {klaar.length > 0 && (
        <div className="afgerond">
          <button type="button" className="link afgerond-knop" aria-expanded={toonKlaar} onClick={() => zetToonKlaar(x => !x)}>
            Afgevinkt ({klaar.length}) {toonKlaar ? '· verbergen' : '· tonen'}
          </button>
          {toonKlaar && <ul className="lijst" aria-label="Afgevinkt">{klaar.map(r => <RegelRij key={r.id} r={r} />)}</ul>}
        </div>
      )}
    </section>
  );
}

function doelNaam(staat: ReturnType<typeof useApp>['staat'], doel: NotitieDoel): string | null {
  if (doel.soort === 'boodschappen') return 'Boodschappen';
  if (doel.soort === 'vakantie') return staat.vakanties.find(v => v.id === doel.id)?.naam ?? null;
  return staat.plannen.find(p => p.id === doel.id)?.titel ?? null;
}

function Koppelingen({ n }: { n: Notitie }) {
  const app = useApp();
  const { staat, vandaag } = app;
  const [kies, zetKies] = useState(false);
  const huidig = staat.notitieKoppelingen.filter(k => k.notitieId === n.id);
  const opties: NotitieDoel[] = [
    { soort: 'boodschappen' as const },
    ...staat.vakanties.filter(v => !v.terug || v.terug >= vandaag).map(v => ({ soort: 'vakantie' as const, id: v.id })),
    ...(app.lokaal && !app.lokaal.plannen ? [] : staat.plannen.filter(p => !p.afgerondOp).map(p => ({ soort: 'plan' as const, id: p.id }))),
  ].filter(d => !huidig.some(k => zelfdeDoel(k.doel, d)));
  return (
    <section aria-labelledby="h-koppel" className="notitie-koppelingen">
      <h2 id="h-koppel" className="sectie-kop">Ook zichtbaar bij</h2>
      <div className="keuzes">
        {huidig.map(k => {
          const naam = doelNaam(staat, k.doel);
          return naam && (
            <button key={k.id} type="button" className="keuze chip" onClick={() => app.notitieOntkoppelen(k)} aria-label={`${naam} loskoppelen`}>
              {naam} <IcSluit width={14} height={14} />
            </button>
          );
        })}
        {opties.length > 0 && <button type="button" className="keuze chip" onClick={() => zetKies(true)}><IcPlus width={14} height={14} /> Koppelen</button>}
      </div>
      {kies && (
        <Venster titel="Ook zichtbaar bij" sluit={() => zetKies(false)}>
          <ul className="lijst">
            {opties.map(d => (
              <li key={d.soort + ('id' in d ? d.id : '')} className="rij">
                <button type="button" className="rij-knop" onClick={() => { app.notitieKoppelen(n.id, d); zetKies(false); }}>
                  <span className="rij-inhoud">
                    <span className="rij-titel">{doelNaam(staat, d)}</span>
                    {d.soort !== 'boodschappen' && <span className="rij-sub"><span className="plek">{d.soort === 'vakantie' ? 'Vakantie' : 'Plan'}</span></span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Venster>
      )}
    </section>
  );
}

function NotitiePagina({ n }: { n: Notitie }) {
  const app = useApp();
  const { openNotitie, huishouden } = app;
  const [menu, zetMenu] = useState(false);
  const { concept, status, wijzig, bewaarNu, mijnBewaren, andereTonen } = useAutoBewaren(n);
  const eigen = n.eigenaar === huishouden.ik;
  return (
    <div className="scherm notitie">
      <div className="vak-navigatie">
        <button type="button" className="terug-link" onClick={() => openNotitie(null)}><IcLinks width={18} height={18} /> Notities</button>
        <span className="notitie-knoppen">
          <button type="button" className={'icoonknop' + (n.vastgepind ? ' aan' : '')} aria-pressed={n.vastgepind}
            aria-label={n.vastgepind ? 'Losmaken' : 'Vastpinnen'} onClick={() => app.notitiePinnen(n, !n.vastgepind)}><IcPin width={20} height={20} /></button>
          <button type="button" className="icoonknop" aria-label="Meer over deze notitie" onClick={() => zetMenu(true)}><IcPunten /></button>
        </span>
      </div>
      <header className="plan-kop">
        <h1 className="sr-only">{n.titel}</h1>
        <input className="detail-titel notitie-titel" value={concept.titel} maxLength={MAX_TITEL} aria-label="Titel"
          onChange={e => wijzig({ titel: e.target.value })} onBlur={bewaarNu} />
        {eigen ? <Zichtbaarheid waarde={concept.zichtbaarheid} kies={w => wijzig({ zichtbaarheid: w })} />
          : <p className="stil-tekst">Zichtbaar voor het huishouden.</p>}
      </header>
      {status === 'conflict' || status === 'fout' ? (
        <div className="notitie-dubbel" role="alert">
          <p>{status === 'conflict' ? 'Iemand anders wijzigde deze notitie intussen. Jouw tekst staat er nog en is niet opgeslagen.'
            : 'Niet opgeslagen. Jouw tekst staat er nog.'}</p>
          <button type="button" className="knop klein" onClick={mijnBewaren}>{status === 'conflict' ? 'Mijn tekst bewaren' : 'Opnieuw proberen'}</button>
          {status === 'conflict' && <button type="button" className="knop klein stil" onClick={andereTonen}>Die van de ander tonen</button>}
        </div>
      ) : null}
      <section className="vak-notitieblok" aria-labelledby="h-aantekening">
        <div className="vak-blok-kop">
          <h2 id="h-aantekening" className="sectie-kop">Aantekening</h2>
          <span className="vak-blok-tel" aria-live="polite">{status === 'bewaard' ? 'Bewaard' : status === 'wacht' ? 'Wordt bewaard…' : ''}</span>
        </div>
        <textarea className="vak-notities" value={concept.tekst} maxLength={MAX_TEKST} rows={5} aria-labelledby="h-aantekening"
          onChange={e => wijzig({ tekst: e.target.value })} onBlur={bewaarNu} />
      </section>
      <Regels n={n} />
      <Koppelingen n={n} />
      {menu && (
        <Venster titel={n.titel} sluit={() => zetMenu(false)}>
          <p className="stil-tekst">Verwijderde notities kun je 30 dagen terugzetten.</p>
          <button type="button" className="knop gevaar breed" onClick={() => { zetMenu(false); app.notitieVerwijderen(n); openNotitie(null); }}>Notitie verwijderen</button>
        </Venster>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Ingangen op andere schermen

/** Voor Meer: één rij naar Notities. */
export function NotitiesRij() {
  const { staat, openNotitie } = useApp();
  const alle = sorteerNotities(staat.notities);
  const sub = !alle.length || !alle[0].vastgepind ? 'Lijstjes en dingen om te onthouden'
    : alle.length === 1 ? alle[0].titel : `${alle[0].titel} en ${alle.length - 1} meer`;
  return (
    <section aria-label="Notities" className="blok meer-vakanties">
      <ul className="lijst">
        <li className="rij">
          <button type="button" className="rij-knop" onClick={() => openNotitie(null)} aria-label={`Notities: ${sub}`}>
            <span className="lid-avatar vak-icoon" aria-hidden="true"><IcNotitie width={20} height={20} /></span>
            <span className="rij-inhoud">
              <span className="rij-titel">Notities</span>
              <span className="rij-sub"><span className="plek">{sub}</span></span>
            </span>
            <IcPijl className="rij-pijl" />
          </button>
        </li>
      </ul>
    </section>
  );
}

const stand = (regels: NotitieRegel[], n: Notitie) =>
  regelsVan(regels, n.id).length ? `${n.titel} · ${aantalOpen(regels, n.id)} open` : n.titel;

/** Op Boodschappen: hoogstens twee gekoppelde notities, anders één kleine link. */
export function BoodschappenNotities() {
  const app = useApp();
  if (!notitiesAan(app)) return null;
  const lijst = gekoppeldAan(app.staat.notities, app.staat.notitieKoppelingen, { soort: 'boodschappen' }).slice(0, 2);
  return (
    <div className="notitie-regel-links">
      {lijst.map(({ notitie }) => (
        <button key={notitie.id} type="button" className="link" onClick={() => app.openNotitie(notitie.id)}>{stand(app.staat.notitieRegels, notitie)}</button>
      ))}
      <button type="button" className="link notitie-alle" onClick={() => app.openNotitie(null)}>{lijst.length ? 'Alle notities' : 'Notities'}</button>
    </div>
  );
}

/** Onder een vakantie of plan: de gekoppelde notities en koppelen. */
export function GekoppeldeNotities({ doel, kop }: { doel: Exclude<NotitieDoel, { soort: 'boodschappen' }>; kop?: boolean }) {
  const app = useApp();
  const [kies, zetKies] = useState(false);
  const [nieuw, zetNieuw] = useState(false);
  if (!notitiesAan(app)) return null;
  const lijst = gekoppeldAan(app.staat.notities, app.staat.notitieKoppelingen, doel);
  const los = sorteerNotities(app.staat.notities).filter(n => !lijst.some(x => x.notitie.id === n.id));
  return (
    <div className="notitie-gekoppeld">
      {lijst.length > 0 && (
        <>
          {kop && <h2 className="sectie-kop">Notities</h2>}
          <ul className="lijst" aria-label="Gekoppelde notities">{lijst.map(({ notitie }) => <NotitieRij key={notitie.id} n={notitie} />)}</ul>
        </>
      )}
      <button type="button" className="tekstknop" onClick={() => (los.length ? zetKies(true) : zetNieuw(true))}>Notitie koppelen</button>
      {kies && (
        <Venster titel="Notitie koppelen" sluit={() => zetKies(false)}>
          <ul className="lijst">
            {los.map(n => (
              <li key={n.id} className="rij">
                <button type="button" className="rij-knop" onClick={() => { app.notitieKoppelen(n.id, doel); zetKies(false); }}>
                  <span className="rij-inhoud"><span className="rij-titel">{n.titel}</span></span>
                  {n.zichtbaarheid === 'prive' && <IcSlot className="rij-slot" />}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="tekstknop" onClick={() => { zetKies(false); zetNieuw(true); }}>Nieuwe notitie</button>
        </Venster>
      )}
      {nieuw && <NieuweNotitieVenster doel={doel} sluit={() => zetNieuw(false)} />}
    </div>
  );
}
