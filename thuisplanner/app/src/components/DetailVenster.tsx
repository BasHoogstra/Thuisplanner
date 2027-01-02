// W1: een rustig detailvenster voor een bestaande afspraak of taak (besluiten D1–D4). Eerst overzicht: de titel, de dag,
// de tijd, wie, en (als ingevuld) waar, herhaling en privé. Een tik op een regel opent alleen dát onderdeel, met dezelfde
// kleine keuzes als de centrale +. "Opslaan" verschijnt pas na een wijziging; bij een reeks wordt dan pas gevraagd: alleen
// deze, of de hele reeks (D3). "Alles bewerken" (het volledige formulier) en "Verwijderen" staan altijd onderaan in beeld
// (voorstel van 23 november: eerst zaten ze achter "Meer…", waardoor een hele reeks verwijderen moeilijk te vinden was). De
// regel "Herhaalt" biedt dezelfde twee acties voor de reeks.
//
// Gegevensbehoud: opslaan bouwt de afspraak op dezelfde manier als het formulier (ItemVenster): notities, voorbereiding,
// de duur van een meerdaagse afspraak, herhaling en de reeksgegevens gaan mee, en de versie bij het openen voorkomt dat
// een gelijktijdige wijziging van een ander stil wordt overschreven.
import { metMensen, taakMensen } from '../lib/mensen';
import { CONFLICT_IN_VENSTER, type Opgeslagen } from '../lib/acties';
import { OPSLAAN_MISLUKT } from '../lib/een-keer';
import { onderdelenVan, plannenAan, statusVelden, TAAK_STATUSSEN, taakStatus, type TaakStatus } from '../lib/plan';
import { useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { dagLabel, isGeldigeDatum, langeDatum, langeDatumHoofdletter, plusDagen, verschilInDagen } from '../lib/datum';
import { regelTekst } from '../lib/herhaalregel';
import { herhalingTekst, losseKerenNogGedeeld, wordtDubbel } from '../lib/herhaling';
import { herhaalFout, staatErAl, verplaatsReeks } from '../lib/taakreeks';
import { magZichtbaarheidKiezen } from '../lib/rechten';
import { nieuwId } from '../lib/store';
import { fase, kiesbareVakanties, MOMENT_NAAM, momentVanVakantie, wanneerInAgenda } from '../lib/vakantie';
import type { Afspraak, Datum, HerhaalTaak, Herhaling, LidId, Taak, TaakMoment } from '../lib/types';
import { DatumKeuze, MomentKeuze, TijdKeuze, WieKeuze } from './Keuzepanelen';
import { IcHerhaal, IcSlot } from './Iconen';
import { Venster } from './Venster';

const minuten = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** De eindtijd bij een nieuwe begintijd: dezelfde duur, of leeg als die niet meer op dezelfde dag past. */
function schuif(oudStart: string, oudEind: string, nieuwStart: string): string {
  if (!oudStart || !oudEind) return '';
  const e = minuten(nieuwStart) + minuten(oudEind) - minuten(oudStart);
  return e > minuten(nieuwStart) && e < 24 * 60 ? `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}` : '';
}

type Paneel = 'dag' | 'tijd' | 'wie' | 'plek' | 'herhaling' | 'vakantie' | 'inAgenda' | 'plan' | 'onderdeel' | 'status' | null;

export function DetailVenster({ item, reeks, taakReeks, sluit, allesBewerken, terugNaar }: {
  item: Afspraak | Taak;
  /** Bij een voorkomen van een herhalende afspraak: de reeks. */
  reeks?: Afspraak;
  /** Bij een keer van een herhalende taak: de reeks (besluit 15). */
  taakReeks?: HerhaalTaak;
  sluit: () => void;
  allesBewerken: () => void;
  terugNaar?: HTMLElement | null;
}) {
  const app = useApp();
  const { vandaag, huishouden, staat, lid } = app;
  const afspraak = item.soort === 'afspraak' ? item : undefined;
  const taak = item.soort === 'taak' ? item : undefined;
  const begin = {
    titel: item.titel ?? '',
    dag: (afspraak ? afspraak.datum : taak!.datum) as Datum | null,
    start: afspraak?.start ?? '',
    eind: afspraak?.eind ?? '',
    wie: afspraak ? afspraak.wie : taakMensen(taak!),
    plek: afspraak?.plek ?? '',
    prive: afspraak?.zichtbaarheid === 'prive',
    vakantie: taak?.vakantieId ?? null,
    inAgenda: (taak?.inAgenda ?? null) as TaakMoment | null,
    plan: taak?.planId ?? null,
    onderdeel: taak?.onderdeelId ?? null,
    status: (taak ? taakStatus(taak) : 'Te doen') as TaakStatus,
  };
  const [titel, zetTitel] = useState(begin.titel);
  const [dag, zetDag] = useState<Datum | null>(begin.dag);
  const [start, zetStart] = useState(begin.start);
  const [eind, zetEind] = useState(begin.eind);
  const [wie, zetWie] = useState<LidId[]>(begin.wie);
  const [plek, zetPlek] = useState(begin.plek);
  const [prive, zetPrive] = useState(begin.prive);
  const [vakantie, zetVakantie] = useState<string | null>(begin.vakantie);
  // Een herhalende taak hoort in v1 niet bij een vakantie of plan.
  const vakanties = taak && !taakReeks ? kiesbareVakanties(staat.vakanties, vandaag, begin.vakantie) : [];
  // P7c (§3.3): de afwijking per taak van wanneer ze in de Agenda staat. null = zoals de vakantie.
  const [inAgenda, zetInAgenda] = useState<TaakMoment | null>(begin.inAgenda);
  // Losgekoppeld van de vakantie: de afwijking wordt leeg. Een datum laat haar staan (datum weg: dan geldt ze weer).
  const inAgendaNu = vakantie ? inAgenda : null;
  const [plan, zetPlan] = useState<string | null>(begin.plan);
  const [onderdeel, zetOnderdeel] = useState<string | null>(begin.onderdeel);
  const [status, zetStatus] = useState<TaakStatus>(begin.status);
  // Besluit 18: alleen in de demo. Een taak hoort bij hoogstens één vakantie of plan. Een afgerond plan is niet te kiezen.
  const plannen = taak && !taakReeks && plannenAan(app) ? (staat.plannen ?? []).filter(p => !p.afgerondOp || p.id === begin.plan) : [];
  const onderdelen = plan && plannenAan(app) ? onderdelenVan(staat.onderdelen ?? [], plan) : [];
  // De drie standen alleen bij een plan-taak; elke andere taak blijft zoals ze was.
  const metStatus = !!plan && plannenAan(app);
  const [paneel, zetPaneel] = useState<Paneel>(null);
  const [verwijderen, zetVerwijderen] = useState(false);
  const [fout, zetFout] = useState<string | null>(null);
  // De versies bij het openen (versiecontrole; in de demo ongebruikt).
  const [beginVersie] = useState(() => item.versie);
  const inReeks = !!reeks || !!taakReeks;
  const [reeksVersie] = useState(() => (reeks ?? taakReeks)?.versie);
  // Na een versieconflict (iemand anders paste het intussen aan) blijft het venster open met je invoer; opnieuw opslaan
  // zet dan bewust jouw waarden door, met de versie die nu bekend is (P1, review PR #54).
  const [conflict, zetConflict] = useState(false);
  const versie = conflict ? item.versie : beginVersie;
  const reeksVersieNu = conflict ? (reeks ?? taakReeks)?.versie : reeksVersie;
  // Lukt het niet, dan blijft het venster open met je invoer (vervolg op #140); bij een conflict met de uitleg daarover.
  const klaar = (u: Opgeslagen | void) => { if (u === 'conflict') zetConflict(true); else if (u === 'fout') zetFout(OPSLAAN_MISLUKT); else sluit(); };
  // Eén opslagactie tegelijk: nog eens klikken bij een trage verbinding verstuurt niets extra.
  const [bezig, zetBezig] = useState(false);
  async function opslaan(bereik?: 'deze' | 'reeks') {
    if (bezig) return;
    zetBezig(true);
    try { await opslaanNu(bereik); } finally { zetBezig(false); }
  }

  const losgemaakt = !!item.reeksId;
  const kanPrive = !!afspraak && magZichtbaarheidKiezen(afspraak, huishouden.ik);
  const herhaling = reeks?.herhaling ?? afspraak?.herhaling;
  const nogGedeeld = afspraak && herhaling ? losseKerenNogGedeeld(staat.items, reeks?.id ?? afspraak.id) : null;
  const gewijzigd = titel.trim().replace(/\s+/g, ' ') !== begin.titel || dag !== begin.dag || start !== begin.start || eind !== begin.eind
    || wie.join() !== begin.wie.join() || plek.trim() !== begin.plek || prive !== begin.prive || vakantie !== begin.vakantie || plan !== begin.plan || onderdeel !== begin.onderdeel || status !== begin.status
    || inAgendaNu !== begin.inAgenda;
  const open = (p: Exclude<Paneel, null>) => zetPaneel(x => (x === p ? null : p));
  const tijd = start ? (eind ? `${start} – ${eind}` : start) : 'Hele dag';
  const wieTekst = wie.length ? wie.map(id => lid(id)?.naam ?? '?').join(', ') : afspraak ? 'Iedereen' : 'Nog niemand';

  function weggooien() {
    zetTitel(begin.titel); zetDag(begin.dag); zetStart(begin.start); zetEind(begin.eind); zetWie(begin.wie);
    zetPlek(begin.plek); zetPrive(begin.prive); zetVakantie(begin.vakantie); zetInAgenda(begin.inAgenda); zetPlan(begin.plan); zetOnderdeel(begin.onderdeel); zetStatus(begin.status); zetPaneel(p => (p === 'herhaling' ? p : null)); zetFout(null);
  }

  async function opslaanNu(bereik?: 'deze' | 'reeks') {
    const t = titel.trim().replace(/\s+/g, ' ');
    if (!t) { zetFout('Geef het even een naam.'); return; }
    if (taak && taakReeks) {
      const van = taak.datum!;
      if (bereik === 'deze') {
        if (dag && staatErAl(staat.items, taakReeks, van, dag)) { zetFout('Op die dag staat deze herhalende taak al. Kies een andere dag.'); return; }
        klaar(await app.wijzigTaakKeer(taakReeks.id, van, { ...taak, titel: t, datum: dag, ...metMensen(taak, wie) }, `${t} aangepast`));
        return;
      }
      if (!dag) { zetFout('Een herhalende taak heeft een dag nodig.'); return; }
      const ritme = dag === van ? { datum: taakReeks.datum, regel: taakReeks.regel } : verplaatsReeks(taakReeks, van, dag, vandaag);
      const mis = herhaalFout(ritme.datum, ritme.regel);
      if (mis) { zetFout(`${mis} Pas de herhaling aan met "Alles bewerken".`); return; }
      klaar(await app.bijwerken({ ...taakReeks, ...ritme, titel: t, ...metMensen(taak, wie), versie: reeksVersieNu }, `Hele reeks ${t} aangepast`));
      return;
    }
    if (taak) {
      // De vakantie alleen meegeven als die is gewijzigd; anders blijft het veld zoals het was (F8).
      const nieuw: Taak = { ...taak, titel: t, datum: dag, ...metMensen(taak, wie), ...(vakantie !== begin.vakantie ? { vakantieId: vakantie } : {}), ...(plan !== begin.plan ? { planId: plan } : {}),
        ...(inAgendaNu !== begin.inAgenda ? { inAgenda: inAgendaNu } : {}),
        ...(onderdeel !== begin.onderdeel ? { onderdeelId: onderdeel } : {}), ...(status !== begin.status ? statusVelden(status, taak, vandaag) : {}), versie };
      klaar(await app.bijwerken(nieuw, `${t} aangepast`));
      return;
    }
    const vorig = afspraak!;
    const datum = dag ?? vorig.datum;
    if (!isGeldigeDatum(datum)) { zetFout('Kies een geldige datum.'); return; }
    const meerdaags = !!vorig.eindDatum;
    if (eind && (!start || (!meerdaags && eind <= start))) { zetFout(start ? 'De eindtijd ligt vóór of op de begintijd.' : 'Vul eerst een begintijd in.'); return; }
    if (reeks && bereik === 'deze' && wordtDubbel(staat.items, reeks.id, vorig.datum, datum)) {
      zetFout('Op die dag staat deze herhalende afspraak al. Kies een andere dag.'); return;
    }
    // Hele reeks vanaf een voorkomen: de reeks schuift even ver op als de dag die je koos.
    const reeksDatum = reeks && bereik === 'reeks' ? plusDagen(reeks.datum, verschilInDagen(vorig.datum, datum)) : datum;
    const doel = reeks && bereik === 'reeks' ? reeksDatum : datum;
    const nieuweHerhaling: Herhaling | undefined = losgemaakt || (reeks && bereik === 'deze') ? undefined
      : reeks ? reeks.herhaling : vorig.herhaling;
    const a: Afspraak = {
      id: vorig.id, soort: 'afspraak', titel: t, datum: doel,
      start: start || undefined, eind: (start && eind) || undefined, plek: plek.trim() || undefined, wie,
      eigenaar: vorig.eigenaar,
      zichtbaarheid: kanPrive ? (prive ? 'prive' : 'huishouden') : vorig.zichtbaarheid,
      // Niet in dit venster, wel bewaren: voorbereiding, notities en de duur van een meerdaagse afspraak (schuift mee).
      voorbereiding: vorig.voorbereiding,
      notities: vorig.notities,
      eindDatum: vorig.eindDatum ? plusDagen(vorig.eindDatum, verschilInDagen(vorig.datum, doel)) : undefined,
      herhaling: nieuweHerhaling,
      reeksId: vorig.reeksId, origineleDatum: vorig.origineleDatum,
    };
    const wanneer = `${dagLabel(doel, vandaag).toLowerCase()}${a.start ? ' ' + a.start : ''}`;
    if (reeks && bereik === 'deze') klaar(await app.wijzigVoorkomen(reeks.id, vorig.datum, { ...a, id: nieuwId('a') }, `${t} aangepast (${wanneer})`));
    else if (reeks) klaar(await app.bijwerken({ ...a, id: reeks.id, versie: reeksVersieNu }, `Hele reeks ${t} aangepast`));
    else klaar(await app.bijwerken({ ...a, versie }, `${t} aangepast (${wanneer})`));
  }

  function verwijder(bereik?: 'deze' | 'reeks') {
    const naam = item.titel ?? 'Afspraak';
    if (reeks && bereik === 'deze') app.verwijderVoorkomen(reeks.id, afspraak!.datum, `${naam} op ${langeDatum(afspraak!.datum)} verwijderd`);
    else if (taakReeks && bereik === 'deze') app.verwijderTaakKeer(taakReeks.id, taak!.datum!, `${naam} op ${langeDatum(taak!.datum!)} verwijderd`);
    else if (taakReeks) app.verwijder([taakReeks.id], `Hele reeks ${naam} verwijderd`);
    else if (reeks) app.verwijderReeks(reeks.id, `Hele reeks ${naam} verwijderd`);
    else app.verwijder([item.id], `${naam} verwijderd`);
    sluit();
  }

  // P7c: de rij "In Agenda" alleen bij een vakantietaak zonder datum (met een datum is de keuze niet van toepassing).
  const gekozenVakantie = vakantie ? staat.vakanties.find(v => v.id === vakantie) : undefined;
  function inAgendaTekst(v: NonNullable<typeof gekozenVakantie>): string {
    const m = inAgenda ?? momentVanVakantie(v);
    const keuze = inAgenda ? MOMENT_NAAM[inAgenda] : 'Zoals de vakantie';
    if (fase(v, vandaag) === 'eerder') return `${keuze} (vakantie voorbij)`;
    if (m === 'alleen-vakantie') return inAgenda ? keuze : `${keuze} (alleen hier)`;
    if (m === 'direct') return inAgenda ? keuze : `${keuze} (direct)`;
    return `${keuze} (${wanneerInAgenda(m, v, vandaag)})`;
  }

  const rij = (p: Exclude<Paneel, null>, label: string, waarde: string, extra?: ReactNode) => (
    <button type="button" className="detail-rij" aria-expanded={paneel === p} onClick={() => open(p)}>
      <span className="detail-label">{label}</span>{' '}
      <span className="detail-waarde">{extra}{waarde}</span>
    </button>
  );

  return (
    <Venster titel={afspraak ? 'Afspraak' : 'Taak'} sluit={sluit} vast={bezig} terugNaar={terugNaar}>
      <div className="detail">
        <label className="sr-only" htmlFor="detail-titel">Wat?</label>
        <input id="detail-titel" className="detail-titel" value={titel} maxLength={80} autoComplete="off"
          onChange={e => { zetTitel(e.target.value); zetFout(null); }} />

        <div className="detail-rijen">
          {rij('dag', 'Dag', dag ? langeDatumHoofdletter(dag) : 'Geen datum')}
          {paneel === 'dag' && (
            <div className="paneel">
              <DatumKeuze vandaag={vandaag} datum={dag} geenDatum={!!taak} kop={inReeks ? 'Wanneer (deze keer)' : 'Wanneer'}
                kies={d => { zetDag(d); zetPaneel(null); zetFout(null); }} />
            </div>
          )}
          {afspraak && rij('tijd', 'Tijd', tijd)}
          {afspraak && paneel === 'tijd' && (
            <div className="paneel">
              <TijdKeuze start={start} eind={eind} metEind kies={(s, e, viaVeld) => {
                // Een andere begintijd met een knop: de eindtijd schuift mee (dezelfde duur), of vervalt als hij niet meer past.
                const nieuwEind = !s ? '' : viaVeld ? e ?? '' : schuif(start, eind, s);
                zetStart(s); zetEind(nieuwEind); zetFout(null); if (!viaVeld) zetPaneel(null);
              }} />
            </div>
          )}
          {rij('wie', afspraak ? 'Voor wie' : 'Wie pakt het op', wieTekst)}
          {paneel === 'wie' && (
            <div className="paneel">
              <WieKeuze leden={huishouden.leden} wie={wie} enkel={!!taak} taak={!!taak} kies={w => { zetWie(w); if (taak) zetPaneel(null); }} />
            </div>
          )}
          {afspraak && (begin.plek || plek) && rij('plek', 'Waar', plek || '—')}
          {afspraak && paneel === 'plek' && (
            <div className="paneel">
              <label className="veld"><span className="sr-only">Waar</span>
                <input id="detail-plek" aria-label="Waar" value={plek} maxLength={80} autoComplete="off" onChange={e => zetPlek(e.target.value)} />
              </label>
            </div>
          )}
          {afspraak && herhaling && !losgemaakt && rij('herhaling', 'Herhaalt', herhalingTekst((reeks ?? afspraak).datum, herhaling), <IcHerhaal />)}
          {taakReeks && rij('herhaling', 'Herhaalt', regelTekst(taakReeks.datum, taakReeks.regel), <IcHerhaal />)}
          {(afspraak || taakReeks) && paneel === 'herhaling' && (
            <div className="paneel">
              {gewijzigd ? (
                // Review PR #55 (P3): met onopgeslagen wijzigingen zou "Herhaling wijzigen" ze stil weggooien en had "Reeks
                // verwijderen…" geen zichtbaar vervolg. Daarom eerst een duidelijke keuze: opslaan of weggooien.
                <p className="stil-tekst" role="status">
                  Je hebt een wijziging die nog niet is opgeslagen. Sla die eerst op of gooi hem weg; daarna kun je hier de herhaling
                  wijzigen of de reeks verwijderen.
                </p>
              ) : (
                <div className="keuzes">
                  <button type="button" className="keuze" onClick={allesBewerken}>Herhaling wijzigen</button>
                  {inReeks && <button type="button" className="keuze gevaar-stil" onClick={() => { zetPaneel(null); zetVerwijderen(true); }}>Reeks verwijderen…</button>}
                </div>
              )}
            </div>
          )}
          {losgemaakt && <p className="detail-noot"><IcHerhaal /> Losgemaakt uit een herhalende {taak ? 'taak' : 'afspraak'}</p>}
          {kanPrive && (
            <button type="button" className="detail-rij" aria-pressed={prive} onClick={() => zetPrive(p => !p)}>
              <span className="detail-label">Zichtbaar</span>{' '}
              <span className="detail-waarde">{prive ? <><IcSlot /> Alleen voor jou</> : 'Voor het hele huishouden'}</span>
            </button>
          )}
          {kanPrive && prive && nogGedeeld && <p className="detail-noot" role="status">{nogGedeeld}</p>}
          {taak && !plan && vakanties.length > 0 && rij('vakantie', 'Vakantie', vakanties.find(v => v.id === vakantie)?.naam ?? 'Geen')}
          {taak && !plan && paneel === 'vakantie' && (
            <div className="paneel">
              <div className="keuzes" role="group" aria-label="Hoort bij vakantie">
                {vakanties.map(v => (
                  <button key={v.id} type="button" className={'keuze' + (vakantie === v.id ? ' aan' : '')} aria-pressed={vakantie === v.id}
                    onClick={() => { zetVakantie(v.id); zetPlan(null); zetOnderdeel(null); zetPaneel(null); }}>{v.naam}</button>
                ))}
                <button type="button" className={'keuze' + (!vakantie ? ' aan' : '')} aria-pressed={!vakantie} onClick={() => { zetVakantie(null); zetPaneel(null); }}>Geen</button>
              </div>
            </div>
          )}
          {taak && !plan && gekozenVakantie && rij('inAgenda', 'In Agenda', inAgendaTekst(gekozenVakantie))}
          {taak && !plan && gekozenVakantie && paneel === 'inAgenda' && (
            <div className="paneel">
              <MomentKeuze gekozen={inAgenda} zoalsVakantie label="In Agenda vanaf" kies={m => { zetInAgenda(m); zetPaneel(null); }} />
            </div>
          )}
          {taak && plannen.length > 0 && rij('plan', 'Plan', plannen.find(p => p.id === plan)?.titel ?? 'Geen')}
          {taak && paneel === 'plan' && (
            <div className="paneel">
              <div className="keuzes" role="group" aria-label="Hoort bij plan">
                {plannen.map(p => (
                  <button key={p.id} type="button" className={'keuze' + (plan === p.id ? ' aan' : '')} aria-pressed={plan === p.id}
                    onClick={() => { if (p.id !== plan) zetOnderdeel(null); zetPlan(p.id); zetVakantie(null); zetPaneel(null); }}>{p.titel}</button>
                ))}
                <button type="button" className={'keuze' + (!plan ? ' aan' : '')} aria-pressed={!plan} onClick={() => { zetPlan(null); zetOnderdeel(null); zetPaneel(null); }}>Geen</button>
              </div>
              {begin.plan && !gewijzigd && <button type="button" className="tekstknop" onClick={() => { sluit(); app.openPlan(begin.plan); }}>Naar het plan</button>}
            </div>
          )}
          {taak && onderdelen.length > 0 && rij('onderdeel', 'Onderdeel', onderdelen.find(o => o.id === onderdeel)?.naam ?? 'Geen')}
          {taak && paneel === 'onderdeel' && (
            <div className="paneel">
              <div className="keuzes" role="group" aria-label="Hoort bij onderdeel">
                {onderdelen.map(o => (
                  <button key={o.id} type="button" className={'keuze' + (onderdeel === o.id ? ' aan' : '')} aria-pressed={onderdeel === o.id}
                    onClick={() => { zetOnderdeel(o.id); zetPaneel(null); }}>{o.naam}</button>
                ))}
                <button type="button" className={'keuze' + (!onderdeel ? ' aan' : '')} aria-pressed={!onderdeel} onClick={() => { zetOnderdeel(null); zetPaneel(null); }}>Geen</button>
              </div>
            </div>
          )}
          {taak && metStatus && rij('status', 'Status', status)}
          {taak && metStatus && paneel === 'status' && (
            <div className="paneel">
              <div className="keuzes" role="group" aria-label="Status van de taak">
                {TAAK_STATUSSEN.map(s => (
                  <button key={s} type="button" className={'keuze' + (status === s ? ' aan' : '')} aria-pressed={status === s}
                    onClick={() => { zetStatus(s); zetPaneel(null); }}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {taak && !metStatus && (
            <div className="detail-rij statisch">
              <span className="detail-label">Status</span>{' '}
              <span className="detail-waarde">{taak.klaar ? 'Afgerond' : 'Nog te doen'}</span>
            </div>
          )}
          {afspraak?.notities && <p className="detail-noot">{afspraak.notities}</p>}
        </div>

        {/* Staat je invoer intussen toch zo opgeslagen (het antwoord viel weg), dan is er niets meer om te melden. */}
        {fout && gewijzigd && <p className="veld-fout" role="alert">{fout}</p>}
        {conflict && <p className="veld-fout" role="alert">{CONFLICT_IN_VENSTER}</p>}

        {gewijzigd ? (
          <div className="detail-acties">
            {inReeks ? (
              <>
                <button type="button" className="knop breed" onClick={() => opslaan('deze')} disabled={bezig}>Alleen deze opslaan</button>
                <button type="button" className="knop breed stil" onClick={() => opslaan('reeks')} disabled={bezig}>Hele reeks opslaan</button>
              </>
            ) : (
              <button type="button" className="knop breed" onClick={() => opslaan()} disabled={bezig}>Opslaan</button>
            )}
            <button type="button" className="tekstknop" onClick={weggooien}>Wijzigingen weggooien</button>
          </div>
        ) : (
          <div className="detail-acties">
            {taak && (
              <button type="button" className="knop breed" onClick={() => { app.wissel(taak.id, taak.klaar ? `${taak.titel} weer open` : `${taak.titel} afgerond`); sluit(); }}>
                {taak.klaar ? 'Weer openzetten' : 'Afgerond'}
              </button>
            )}
            {!verwijderen && (
              <div className="detail-tweede">
                <button type="button" className="knop stil" onClick={allesBewerken}>Alles bewerken</button>
                <button type="button" className="knop stil detail-weg" onClick={() => zetVerwijderen(true)}>Verwijderen</button>
              </div>
            )}
            {verwijderen && (
              <div className="detail-bevestig" role="group" aria-label="Verwijderen bevestigen">
                <p>{inReeks ? `${item.titel ?? 'Deze afspraak'} herhaalt. Wat wil je verwijderen?` : `${item.titel ?? 'Dit'} verwijderen?`}</p>
                {inReeks ? (
                  <>
                    <button type="button" className="knop breed gevaar" onClick={() => verwijder('deze')}>Alleen deze verwijderen</button>
                    <button type="button" className="knop breed gevaar stil-gevaar" onClick={() => verwijder('reeks')}>Hele reeks verwijderen</button>
                  </>
                ) : (
                  <button type="button" className="knop breed gevaar" onClick={() => verwijder()}>Ja, verwijderen</button>
                )}
                <button type="button" className="knop breed stil" onClick={() => zetVerwijderen(false)}>Nee, terug</button>
              </div>
            )}
          </div>
        )}
      </div>
    </Venster>
  );
}
