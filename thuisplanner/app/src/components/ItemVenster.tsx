import { metMensen, taakMensen } from '../lib/mensen';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useApp, type Soort } from '../lib/context';
import { CONFLICT_IN_VENSTER, type Opgeslagen } from '../lib/acties';
import { OPSLAAN_MISLUKT, useEenKeer } from '../lib/een-keer';
import { dagLabel, isGeldigeDatum, langeDatum, langeDatumHoofdletter, plusDagen, verschilInDagen } from '../lib/datum';
import { FREQUENTIES, herhalingTekst, losseKerenNogGedeeld, vindAfspraak, wordtDubbel } from '../lib/herhaling';
import { splitsBoodschappen } from '../lib/boodschappen';
import { regelTekst } from '../lib/herhaalregel';
import { GEEN_HERHALING, herhaalFout, herhaalTakenAan, keuzeVan, nieuwRitme, regelUitKeuze, staatErAl, vindReeks, vindTaak, type HerhaalKeuze } from '../lib/taakreeks';
import { isBezetVanAnder, magZichtbaarheidKiezen } from '../lib/rechten';
import { nieuwId } from '../lib/store';
import { kiesbareVakanties } from '../lib/vakantie';
import type { Afspraak, Boodschap, Datum, Frequentie, HerhaalTaak, Herhaling, LidId, Taak } from '../lib/types';
import { tijdTekst, Wie } from './Rijen';
import { IcHerhaal, IcSlot } from './Iconen';
import { TaakHerhaling } from './TaakHerhaling';
import { Venster } from './Venster';
import { OnbevestigdVenster } from './Lokaal';
import { SnelInvoer, type Voorinvulling } from './SnelInvoer';
import { SpulVenster } from './SpullenVensters';
import { VakantieVenster } from './VakantieVensters';
import { DetailVenster } from './DetailVenster';

const SOORTEN: { id: Soort; label: string }[] = [
  { id: 'afspraak', label: 'Afspraak' },
  { id: 'taak', label: 'Taak' },
  { id: 'boodschap', label: 'Boodschap' },
];
const PLACEHOLDER: Record<Soort, string> = {
  afspraak: 'Bijvoorbeeld: Kapper',
  taak: 'Bijvoorbeeld: Fietsband plakken',
  boodschap: 'Bijvoorbeeld: Eieren, kaas, appels',
};
const NAAM: Record<Soort, string> = { afspraak: 'Afspraak', taak: 'Taak', boodschap: 'Boodschap' };
/** Snelle begintijden; een andere tijd kan via "Andere tijd" (docs/thuisplanner-snelinvoer.md, deel A). */
export const SNELLE_TIJDEN = ['09:00', '12:00', '15:30', '18:00'];

export type VensterOpdracht =
  | { type: 'nieuw'; soort?: Soort; datum?: Datum }
  | { type: 'bewerk'; id: string };

/** Kiest het juiste venster: nieuw, bewerken, of alleen-lezen voor een privé-afspraak van een ander. */
export function ItemVenster({ opdracht, sluit }: { opdracht: VensterOpdracht; sluit: () => void }) {
  const { staat, huishouden, vandaag, openSpullen } = useApp();
  // Nieuw: eerst de zin (B2, besluit V4/K1); "Alles invullen" opent het formulier met wat er al herkend is.
  const [vul, zetVul] = useState<Voorinvulling | null>(null);
  // Een snelactie met een eigen venster: een spul (gedeeld of persoonlijk) of een vakantie (vertrek en terug).
  const [eigen, zetEigen] = useState<'spul' | 'vakantie' | null>(null);
  // Bestaand: eerst het rustige overzicht (W1); "Alles bewerken" opent het volledige formulier.
  const [alles, zetAlles] = useState(false);
  // Wie het venster opende (de +): daar gaat de focus na sluiten heen, ook na de wissel van de zin naar het formulier.
  const opener = useRef(document.activeElement as HTMLElement | null);
  if (opdracht.type === 'nieuw') {
    if (eigen === 'spul') return <SpulVenster sluit={sluit} terugNaar={opener.current} opBewaard={id => openSpullen(`spul/${encodeURIComponent(id)}`)} />;
    if (eigen === 'vakantie') return <VakantieVenster sluit={sluit} terugNaar={opener.current} />;
    if (!vul) return <SnelInvoer standaard={{ soort: opdracht.soort, datum: opdracht.datum }} sluit={sluit} allesInvullen={zetVul} eigenVenster={zetEigen} terugNaar={opener.current} />;
    return <Formulier soortBegin={vul.soort} datumBegin={vul.datum ?? opdracht.datum} voorinvulling={vul} sluit={sluit} terugNaar={opener.current} />;
  }
  // Een voorkomen van een herhalende afspraak of taak heeft een berekend id ("reeks@datum").
  const item = staat.items.find((i): i is Boodschap => i.id === opdracht.id && i.soort === 'boodschap')
    ?? vindTaak(staat.items, opdracht.id, vandaag) ?? vindAfspraak(staat.items, opdracht.id);
  if (!item) return null;
  // Lokale modus: wat de server nog niet heeft bevestigd, kun je niet aanpassen; wel opnieuw proberen of vergeten.
  // Een opdracht waarvan de inhoud bewust niet op dit toestel bewaard is (P1, zie de sync-module): opnieuw
  // invoeren, met dezelfde opdracht-ID. Bevestigt de server hem intussen toch, dan wisselt dit venster vanzelf
  // naar het bewaarde item (andere key, dus een vers formulier).
  if (item.sync === 'zonder-inhoud') {
    const prive = item.soort === 'afspraak' && item.zichtbaarheid === 'prive';
    return <Formulier key="herinvoer" herinvoerId={item.id} herinvoerPrive={prive} soortBegin={item.soort} sluit={sluit} />;
  }
  // Een bevestigd item (versie > 0) dat nu wordt bijgewerkt, is even "wachtend": dan blijft het bewerkvenster staan, anders
  // verdwijnt je invoer bij een conflict (P1, review PR #54). Alleen een nog niet bevestigde toevoeging gaat naar dit venster.
  const bijwerkenBezig = item.sync === 'wachtend' && (item.versie ?? 0) > 0;
  if (item.sync && !bijwerkenBezig) {
    const naam = item.soort === 'boodschap' ? item.naam : item.titel ?? '';
    return <OnbevestigdVenster id={item.soort === 'boodschap' ? item.id : item.voorkomenVan ?? item.id} naam={naam} sync={item.sync} sluit={sluit} />;
  }
  if (item.soort === 'afspraak' && isBezetVanAnder(item, huishouden.ik)) return <BezetVenster a={item} sluit={sluit} />;
  if (item.soort !== 'boodschap' && !alles) {
    const reeks = item.soort === 'afspraak' && item.voorkomenVan
      ? staat.items.find((i): i is Afspraak => i.id === item.voorkomenVan && i.soort === 'afspraak') : undefined;
    return <DetailVenster key={item.id} item={item} reeks={reeks} taakReeks={item.soort === 'taak' ? vindReeks(staat.items, item.voorkomenVan) : undefined} sluit={sluit} allesBewerken={() => zetAlles(true)} terugNaar={opener.current} />;
  }
  return <Formulier key="bewerk" bestaand={item} sluit={sluit} terugNaar={opener.current} />;
}

function BezetVenster({ a, sluit }: { a: Afspraak; sluit: () => void }) {
  const { lid } = useApp();
  const eigenaar = lid(a.eigenaar)?.naam ?? 'Iemand';
  return (
    <Venster titel="Bezet" sluit={sluit}>
      <div className="bezet-info">
        <p className="bezet-regel">{langeDatumHoofdletter(a.datum)} · {tijdTekst(a)}</p>
        <p className="bezet-regel"><Wie ids={a.wie} /></p>
        <p className="stil-tekst"><IcSlot /> Dit is een privé-afspraak van {eigenaar}. Je ziet alleen dat {eigenaar} dan bezet is;
          alleen {eigenaar} kan de details zien en wijzigen.</p>
      </div>
      <button type="button" className="knop breed stil" onClick={sluit}>Sluiten</button>
    </Venster>
  );
}

function Formulier({ bestaand, soortBegin, datumBegin, herinvoerId, herinvoerPrive = false, voorinvulling: vi, sluit, terugNaar }: {
  bestaand?: Afspraak | Taak | Boodschap; soortBegin?: Soort; datumBegin?: Datum;
  /** Uit de zin (Alles invullen): wat er al herkend is. */
  voorinvulling?: Voorinvulling;
  terugNaar?: HTMLElement | null;
  /** Opnieuw invoeren van een opdracht zonder bewaarde inhoud (P1), met deze opdracht-ID. */
  herinvoerId?: string;
  /** Bij opnieuw invoeren: de afspraak was privé (dat blijft zo). */
  herinvoerPrive?: boolean;
  sluit: () => void;
}) {
  const app = useApp();
  const { vandaag, huishouden, staat } = app;
  const [soort, zetSoort] = useState<Soort>(bestaand?.soort ?? soortBegin ?? 'afspraak');
  const [titel, zetTitel] = useState(bestaand ? (bestaand.soort === 'boodschap' ? bestaand.naam : bestaand.titel ?? '') : vi?.titel ?? '');
  const [dag, zetDag] = useState<Datum | 'ooit'>(() => {
    if (bestaand?.soort === 'afspraak') return bestaand.datum;
    if (bestaand?.soort === 'taak') return bestaand.datum ?? 'ooit';
    if (vi) return vi.datum ?? (vi.soort === 'taak' ? 'ooit' : vandaag);
    return datumBegin ?? vandaag;
  });
  const [start, zetStart] = useState(bestaand?.soort === 'afspraak' ? bestaand.start ?? '' : vi?.start ?? '');
  const [eind, zetEind] = useState(bestaand?.soort === 'afspraak' ? bestaand.eind ?? '' : vi?.eind ?? '');
  const [plek, zetPlek] = useState(bestaand?.soort === 'afspraak' ? bestaand.plek ?? '' : vi?.plek ?? '');
  const [wie, zetWie] = useState<LidId[]>(
    bestaand?.soort === 'afspraak' ? bestaand.wie : bestaand?.soort === 'taak' ? taakMensen(bestaand) : vi?.wie ?? []);
  const [prive, zetPrive] = useState(herinvoerPrive || (bestaand?.soort === 'afspraak' && bestaand.zichtbaarheid === 'prive') || !!vi?.prive);
  // F8: uit de slimme + ("Alles invullen"): de gekozen vakantie en Later nodig / Nu te kopen gaan mee en blijven te wijzigen.
  const metVakantie = !bestaand && !herinvoerId && (!!vi?.vakantieId || vi?.later !== undefined);
  const [vakantieKeuze, zetVakantieKeuze] = useState<string | null>(vi?.vakantieId ?? null);
  const [laterKeuze, zetLaterKeuze] = useState(!!vi?.later);
  // Herhaling. Bij een voorkomen van een reeks kies je eerst: alleen deze afspraak, of de hele reeks.
  const voorkomen = bestaand?.soort === 'afspraak' ? bestaand : undefined;
  const reeks = voorkomen?.voorkomenVan
    ? staat.items.find((i): i is Afspraak => i.id === voorkomen.voorkomenVan && i.soort === 'afspraak') : undefined;
  const losgemaakt = !!voorkomen?.reeksId;
  // Herhalende taken (besluit 15): dezelfde keuze bij een keer van een reeks.
  const taakNu = bestaand?.soort === 'taak' ? bestaand : undefined;
  const taakReeks = vindReeks(staat.items, taakNu?.voorkomenVan);
  const inReeks = !!reeks || !!taakReeks;
  const [taakHerhaal, zetTaakHerhaal] = useState<HerhaalKeuze>(() => (taakReeks ? keuzeVan(taakReeks.regel)
    : vi?.taakHerhaling ?? GEEN_HERHALING));
  const [bereik, zetBereik] = useState<'deze' | 'reeks'>('deze');
  // De versie bij het openen. Wijzigt iemand anders het intussen, dan weigert de server het opslaan
  // (versieconflict) in plaats van diens wijziging stil te overschrijven. In de demo-modus ongebruikt.
  const [beginVersie] = useState(() => bestaand?.versie);
  const [reeksVersie] = useState(() => (reeks ?? taakReeks)?.versie);
  // Na een versieconflict blijft het venster open met je invoer; opnieuw opslaan zet dan bewust jouw waarden door, met de
  // versie die nu bekend is (P1, review PR #54).
  const [conflict, zetConflict] = useState(false);
  const versieNu = conflict ? bestaand?.versie : beginVersie;
  const reeksVersieNu = conflict ? (reeks ?? taakReeks)?.versie : reeksVersie;
  const [freq, zetFreq] = useState<Frequentie | 'geen'>(voorkomen?.herhaling?.freq ?? vi?.herhaling?.freq ?? 'geen');
  const [herhaalTot, zetHerhaalTot] = useState(voorkomen?.herhaling?.tot ?? vi?.herhaling?.tot ?? '');
  const [fout, zetFout] = useState<{ veld: 'titel' | 'tijd' | 'dag' | 'herhaling'; tekst: string } | null>(null);
  // Rustiger venster: een snelle tijd is één tik; de klokkiezer en de eindtijd verschijnen pas als je ze vraagt.
  // Waar, herhalen en privé staan achter "Meer opties", behalve als er al iets is ingevuld: een ingevulde
  // waarde is nooit onzichtbaar. Eenmaal open, blijft het open.
  const [andereTijd, zetAndereTijd] = useState(() => start !== '' && !SNELLE_TIJDEN.includes(start));
  const [toonEind, zetToonEind] = useState(() => eind !== '');
  const [meerOpen, zetMeerOpen] = useState(() => plek !== '' || prive || (freq !== 'geen' && !reeks && !losgemaakt));
  const veld = useRef<HTMLInputElement>(null);
  const startVeld = useRef<HTMLInputElement>(null);
  const eindVeld = useRef<HTMLInputElement>(null);
  const plekVeld = useRef<HTMLInputElement>(null);
  // Na een tik op "Andere tijd", "Eindtijd" of "Meer opties" gaat de cursor naar het veld dat dan verschijnt.
  const focusNa = useRef<RefObject<HTMLInputElement | null> | null>(null);

  useEffect(() => { if (!bestaand) veld.current?.focus(); }, [soort, bestaand]);
  useEffect(() => {
    if (!focusNa.current) return;
    focusNa.current.current?.focus();
    focusNa.current = null;
  });

  const snelDagen = [0, 1, 2].map(n => plusDagen(vandaag, n));
  const andereDag = dag !== 'ooit' && !snelDagen.includes(dag);
  const [toonDatum, zetToonDatum] = useState(andereDag);
  const kanPriveKiezen = soort === 'afspraak'
    && magZichtbaarheidKiezen(bestaand?.soort === 'afspraak' ? bestaand : null, huishouden.ik);
  const toonHerhaling = soort === 'afspraak' && !losgemaakt && (!reeks || bereik === 'reeks');

  // Een losgemaakte of afgeronde taak, of een taak bij een vakantie of plan, kan in v1 niet herhalen (tasks_recurrence_check).
  const toonTaakHerhaling = soort === 'taak' && herhaalTakenAan() && !(metVakantie && vakantieKeuze)
    && (taakReeks ? bereik === 'reeks' : !taakNu || (!taakNu.klaar && !taakNu.reeksId && !taakNu.vakantieId && !taakNu.planId));

  function kiesBereik(b: 'deze' | 'reeks') {
    const r = reeks ?? taakReeks, deze = voorkomen ?? taakNu;
    if (!r || !deze) return;
    zetBereik(b);
    zetFout(null);
    // De hele reeks begint op de eerste keer; één voorkomen staat op zijn eigen dag.
    zetDag(b === 'reeks' ? r.datum : deze.datum ?? 'ooit');
    zetToonDatum(false);
  }

  // Via de klik op de knop (ook Enter in een veld "klikt" die knop), niet via het verzenden van het formulier:
  // zo werkt het ook in een afgeschermd frame waar formulieren verzenden niet mag.
  // Eén keer tegelijk, en het venster wacht op het antwoord: lukt het niet, dan blijft je invoer staan (vervolg op #140).
  const { bezig, bewaar } = useEenKeer(opslaan);
  async function opslaan() {
    let uitkomst: Opgeslagen | void = undefined;
    let veilig = true;
    const t = titel.trim().replace(/\s+/g, ' ');
    if (!t) {
      zetFout({ veld: 'titel', tekst: soort === 'boodschap' ? 'Wat moet er gehaald worden?' : 'Geef het even een naam.' });
      veld.current?.focus();
      return;
    }
    if (soort !== 'boodschap' && dag !== 'ooit' && !isGeldigeDatum(dag)) {
      zetFout({ veld: 'dag', tekst: 'Kies een geldige datum.' });
      return;
    }
    // Een meerdaagse afspraak (van de server) mag eindigen op een vroegere klok dan hij begon.
    const meerdaags = bestaand?.soort === 'afspraak' && !!bestaand.eindDatum;
    if (soort === 'afspraak' && eind && (!start || (!meerdaags && eind <= start))) {
      zetFout({ veld: 'tijd', tekst: start ? 'De eindtijd ligt vóór of op de begintijd.' : 'Vul eerst een begintijd in.' });
      return;
    }

    if (soort === 'afspraak') {
      const datum = dag as Datum;
      if (toonHerhaling && freq !== 'geen' && herhaalTot && (!isGeldigeDatum(herhaalTot) || herhaalTot < datum)) {
        zetFout({ veld: 'herhaling', tekst: 'De laatste keer ligt vóór de eerste keer.' });
        return;
      }
      const vorig = voorkomen;
      if (reeks && vorig && bereik === 'deze' && wordtDubbel(staat.items, reeks.id, vorig.datum, datum)) {
        zetFout({ veld: 'dag', tekst: 'Op die dag staat deze herhalende afspraak al. Kies een andere dag.' });
        return;
      }
      const herhaling: Herhaling | undefined = toonHerhaling && freq !== 'geen'
        ? { freq, tot: herhaalTot || null, uitzonderingen: reeks && bereik === 'reeks' ? reeks.herhaling?.uitzonderingen : vorig?.herhaling?.uitzonderingen }
        : undefined;
      const a: Afspraak = {
        id: vorig?.id ?? nieuwId('a'), soort: 'afspraak', titel: t, datum,
        start: start || undefined, eind: (start && eind) || undefined, plek: plek.trim() || undefined, wie,
        eigenaar: vorig?.eigenaar ?? huishouden.ik,
        zichtbaarheid: kanPriveKiezen ? (prive ? 'prive' : 'huishouden') : vorig?.zichtbaarheid ?? 'huishouden',
        voorbereiding: vorig?.voorbereiding,
        // Niet in het venster, wel bewaren: notities, en de duur van een meerdaagse afspraak (verschuift mee).
        notities: vorig?.notities,
        eindDatum: vorig?.eindDatum ? plusDagen(vorig.eindDatum, verschilInDagen(vorig.datum, datum)) : undefined,
        herhaling,
        reeksId: vorig?.reeksId, origineleDatum: vorig?.origineleDatum,
      };
      const wanneer = `${dagLabel(datum, vandaag).toLowerCase()}${a.start ? ' ' + a.start : ''}`;
      if (herinvoerId && app.lokaal) {
        // Zelfde opdracht, nu met inhoud; privé blijft privé en gedeeld blijft gedeeld (zo is hij aangemaakt).
        veilig = await app.lokaal.herinvoeren(herinvoerId, { ...a, zichtbaarheid: herinvoerPrive ? 'prive' : 'huishouden' }, `${t} staat in de agenda (${wanneer})`);
      } else if (reeks && vorig && bereik === 'deze') {
        uitkomst = await app.wijzigVoorkomen(reeks.id, vorig.datum, { ...a, id: nieuwId('a') }, `${t} aangepast (${wanneer})`);
      } else if (reeks && bereik === 'reeks') {
        uitkomst = await app.bijwerken({ ...a, id: reeks.id, versie: reeksVersieNu }, herhaling ? `Hele reeks ${t} aangepast` : `${t} herhaalt niet meer`);
      } else if (vorig) {
        uitkomst = await app.bijwerken({ ...a, versie: versieNu }, `${t} aangepast (${wanneer})`);
      } else {
        veilig = !(await app.toevoegen([a], herhaling ? `${t} staat in de agenda (${herhalingTekst(datum, herhaling).toLowerCase()})`
          : `${t} staat in de agenda (${wanneer})`)).length;
      }
    } else if (soort === 'taak') {
      const vorig = taakNu;
      const herhaald = toonTaakHerhaling && taakHerhaal.soort !== 'geen' ? regelUitKeuze(taakHerhaal, dag === 'ooit' ? vandaag : dag) : null;
      const herhaalProbleem = herhaald && herhaalFout(herhaald.datum, herhaald.regel);
      if (herhaalProbleem) return;   // de uitleg staat bij de keuze
      if (taakReeks && vorig?.datum && bereik === 'deze' && dag !== 'ooit' && staatErAl(staat.items, taakReeks, vorig.datum, dag)) {
        zetFout({ veld: 'dag', tekst: 'Op die dag staat deze herhalende taak al. Kies een andere dag.' });
        return;
      }
      // De oude taak gaat mee: wat dit formulier niet toont (plan, onderdeel, Bezig), blijft staan.
      const taak = {
        ...(vorig ?? {}),
        id: vorig?.id ?? nieuwId('t'), soort: 'taak' as const, titel: t, datum: dag === 'ooit' ? null : dag,
        ...metMensen(vorig, wie), klaar: vorig?.klaar ?? false, klaarOp: vorig?.klaarOp ?? null, versie: versieNu,
        // Dit formulier toont de vakantie niet; een bestaande koppeling blijft staan (F8). Uit de slimme +: de gekozen.
        vakantieId: vorig ? vorig.vakantieId : metVakantie && vakantieKeuze ? vakantieKeuze : undefined,
      };
      if (herinvoerId && app.lokaal && !herhaald) veilig = await app.lokaal.herinvoeren(herinvoerId, { ...taak, id: herinvoerId }, `${t} staat op de takenlijst`);
      else if (herhaald) {
        const { datum, regel } = taakReeks ? nieuwRitme(taakReeks, herhaald.datum, herhaald.regel, vandaag) : herhaald;
        const r: HerhaalTaak = {
          id: taakReeks?.id ?? taak.id, soort: 'taakreeks', titel: t, datum, regel, ...metMensen(vorig, wie), afwijkingen: taakReeks?.afwijkingen ?? [],
          ...(vorig?.spulId !== undefined ? { spulId: vorig.spulId } : {}), versie: taakReeks ? reeksVersieNu : versieNu,
        };
        if (herinvoerId && app.lokaal) veilig = await app.lokaal.herinvoeren(herinvoerId, { ...r, id: herinvoerId }, `${t} staat op de takenlijst (${regelTekst(datum, regel).toLowerCase()})`);
        else if (vorig) uitkomst = await app.bijwerken(r, taakReeks ? `Hele reeks ${t} aangepast` : `${t} herhaalt nu (${regelTekst(datum, regel).toLowerCase()})`);
        else veilig = !(await app.toevoegen([r], `${t} staat op de takenlijst (${regelTekst(datum, regel).toLowerCase()})`)).length;
      } else if (taakReeks && bereik === 'reeks') {
        // Herhaalt niet meer: de reeks wordt een gewone taak, op de dag van de keer die je open had.
        const { voorkomenVan: _, ...los } = taak;
        uitkomst = await app.bijwerken({ ...los, id: taakReeks.id, datum: dag === taakReeks.datum ? vorig?.datum ?? dag : taak.datum, klaar: false, klaarOp: null, versie: reeksVersieNu }, `${t} herhaalt niet meer`);
      } else if (taakReeks && vorig?.datum) {
        uitkomst = await app.wijzigTaakKeer(taakReeks.id, vorig.datum, taak, `${t} aangepast`);
      }
      else if (vorig) uitkomst = await app.bijwerken(taak, `${t} aangepast`);
      else {
        const v = taak.vakantieId ? staat.vakanties?.find(x => x.id === taak.vakantieId) : undefined;
        veilig = !(await app.toevoegen([taak], v ? `${t} staat bij de voorbereidingen van ${v.naam}` : dag === 'ooit' ? `${t} staat op de lijst voor later` : `${t} staat op de takenlijst`)).length;
      }
    } else if (herinvoerId && app.lokaal) {
      // Eén boodschap: dezelfde opdracht, dus niet splitsen in meerdere.
      const naam = t.charAt(0).toUpperCase() + t.slice(1);
      veilig = await app.lokaal.herinvoeren(herinvoerId, { id: herinvoerId, soort: 'boodschap', naam, afgevinkt: false }, `${naam} staat op de lijst`);
    } else if (bestaand?.soort === 'boodschap') {
      uitkomst = await app.bijwerken({ ...bestaand, naam: t.charAt(0).toUpperCase() + t.slice(1), versie: versieNu }, `${t} aangepast`);
    } else {
      // Alleen wat niet veilig is, blijft in het veld staan; de rest is al opgeslagen.
      const niet = await (metVakantie ? app.voegBoodschappenToe(splitsBoodschappen(t), vakantieKeuze ?? undefined, laterKeuze) : app.voegBoodschappenToe(splitsBoodschappen(t)));
      if (niet.length) { zetTitel(niet.join(', ')); veilig = false; }
    }
    if (uitkomst === 'conflict') { zetConflict(true); return; }
    if (uitkomst === 'fout' || !veilig) { zetFout({ veld: 'titel', tekst: OPSLAAN_MISLUKT }); return; }
    sluit();
  }

  function verwijder() {
    if (!bestaand) return;
    const naam = bestaand.soort === 'boodschap' ? bestaand.naam : bestaand.titel ?? 'Afspraak';
    if (reeks && voorkomen && bereik === 'deze') {
      app.verwijderVoorkomen(reeks.id, voorkomen.datum, `${naam} op ${langeDatum(voorkomen.datum)} verwijderd`);
    } else if (taakReeks && taakNu?.datum && bereik === 'deze') {
      app.verwijderTaakKeer(taakReeks.id, taakNu.datum, `${naam} op ${langeDatum(taakNu.datum)} verwijderd`);
    } else if (taakReeks) {
      app.verwijder([taakReeks.id], `Hele reeks ${naam} verwijderd`);
    } else if (reeks) {
      app.verwijderReeks(reeks.id, `Hele reeks ${naam} verwijderd`);
    } else {
      app.verwijder([bestaand.id], `${naam} verwijderd`);
    }
    sluit();
  }

  const keuzeWie = (enkel: boolean) => (
    <div className="keuzes" role="group" aria-label={soort === 'taak' ? 'Wie pakt het op' : 'Voor wie'}>
      {huishouden.leden.map(l => {
        const aan = wie.includes(l.id);
        return (
          <button type="button" key={l.id} className={'keuze' + (aan ? ' aan' : '')} aria-pressed={aan}
            onClick={() => zetWie(enkel ? (aan ? [] : [l.id]) : aan ? wie.filter(x => x !== l.id) : [...wie, l.id])}>
            <span className="stip" style={{ background: l.kleur }} aria-hidden="true" />{l.naam}
          </button>
        );
      })}
    </div>
  );

  const kies = (d: Datum | 'ooit') => { zetDag(d); if (d === 'ooit') zetTaakHerhaal(GEEN_HERHALING); zetToonDatum(false); setFoutWeg(); };
  const setFoutWeg = () => zetFout(null);
  /** Een snelle tijd of de hele dag; de hele dag heeft geen eindtijd. */
  function kiesTijd(t: string) {
    zetStart(t);
    zetAndereTijd(false);
    if (!t) { zetEind(''); zetToonEind(false); }
    setFoutWeg();
  }

  const herhalen = (
    <div className="veld">
      <span className="veld-label" id="herhaal-label">Herhalen?</span>
      <div className="keuzes" role="group" aria-labelledby="herhaal-label">
        {[{ id: 'geen' as const, label: 'Niet' }, ...FREQUENTIES].map(f => (
          <button type="button" key={f.id} className={'keuze' + (freq === f.id ? ' aan' : '')} aria-pressed={freq === f.id}
            onClick={() => { zetFreq(f.id); setFoutWeg(); }}>{f.label}</button>
        ))}
      </div>
      {freq !== 'geen' && (
        <label className="veld-sub tot-veld">
          <span className="tijd-label">Tot en met <span className="optioneel">(leeg = zonder einde)</span></span>
          <input type="date" id="item-herhaal-tot" value={herhaalTot} aria-label="Tot en met"
            onChange={e => { zetHerhaalTot(e.target.value); setFoutWeg(); }} aria-invalid={fout?.veld === 'herhaling'} />
        </label>
      )}
      {fout?.veld === 'herhaling' && <span className="veld-fout">{fout.tekst}</span>}
    </div>
  );

  const nogGedeeld = bestaand?.soort === 'afspraak' ? losseKerenNogGedeeld(staat.items, reeks?.id ?? bestaand.id) : null;
  const priveSchakel = (
    <label className="schakel">
      <input type="checkbox" id="item-prive" checked={prive} disabled={!!herinvoerId} onChange={e => zetPrive(e.target.checked)} />
      <span>
        Privé
        <small>Anderen zien alleen dat je bezet bent.</small>
        {prive && nogGedeeld && <small role="status">{nogGedeeld}</small>}
      </span>
    </label>
  );

  return (
    <Venster terugNaar={terugNaar} titel={herinvoerId ? (herinvoerPrive ? 'Privé-afspraak opnieuw invoeren' : `${NAAM[soort]} opnieuw invoeren`) : bestaand ? NAAM[soort] : 'Toevoegen'} sluit={sluit} vast={bezig}>
      {herinvoerId && (
        <p className="stil-tekst herinvoer-uitleg">
          {herinvoerPrive ? 'Deze privé-afspraak' : soort === 'afspraak' ? 'Deze afspraak' : soort === 'taak' ? 'Deze taak' : 'Deze boodschap'} is
          nog niet door de server bevestigd. De inhoud is om privacyredenen niet op dit toestel bewaard. Vul het opnieuw in:
          het blijft dezelfde opdracht, dus er komt geen tweede bij.
        </p>
      )}
      {!bestaand && !herinvoerId && (
        <div className="segment" role="tablist" aria-label="Soort">
          {SOORTEN.map(s => (
            <button key={s.id} type="button" role="tab" aria-selected={soort === s.id}
              className={'segment-knop' + (soort === s.id ? ' aan' : '')}
              onClick={() => { zetSoort(s.id); setFoutWeg(); zetWie([]); if (s.id === 'afspraak' && dag === 'ooit') zetDag(vandaag); }}>
              {s.label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={bewaar} noValidate>
        {inReeks && (
          <div className="reeks-info">
            <p className="reeks-regel"><IcHerhaal /> {taakReeks ? regelTekst(taakReeks.datum, taakReeks.regel) : reeks?.herhaling && herhalingTekst(reeks.datum, reeks.herhaling)}</p>
            <div className="segment klein" role="radiogroup" aria-label="Wat wil je wijzigen?">
              {(['deze', 'reeks'] as const).map(b => (
                <button key={b} type="button" role="radio" aria-checked={bereik === b}
                  className={'segment-knop' + (bereik === b ? ' aan' : '')} onClick={() => kiesBereik(b)}>
                  {b === 'deze' ? 'Alleen deze' : 'Hele reeks'}
                </button>
              ))}
            </div>
          </div>
        )}
        {losgemaakt && <p className="reeks-regel stil-tekst"><IcHerhaal /> Losgemaakt uit een herhalende afspraak</p>}
        <label className="veld">
          <span className="veld-label">{soort === 'boodschap' ? (bestaand || herinvoerId ? 'Naam' : 'Wat is er nodig?') : 'Wat?'}</span>
          <input ref={veld} id="item-titel" value={titel} onChange={e => { zetTitel(e.target.value); setFoutWeg(); }}
            placeholder={PLACEHOLDER[soort]} autoComplete="off" maxLength={soort === 'boodschap' && !bestaand ? 200 : 80}
            aria-invalid={fout?.veld === 'titel'} aria-describedby={fout?.veld === 'titel' ? 'item-fout' : undefined} />
          {soort === 'boodschap' && !bestaand && <span className="veld-hulp">Meerdere tegelijk? Scheid ze met komma's.</span>}
          {fout?.veld === 'titel' && <span className="veld-fout" id="item-fout">{fout.tekst}</span>}
          {conflict && <span className="veld-fout" role="alert">{CONFLICT_IN_VENSTER}</span>}
        </label>

        {soort !== 'boodschap' && (
          <div className="veld">
            <span className="veld-label" id="wanneer-label">{inReeks && bereik === 'reeks' ? 'Eerste keer' : 'Wanneer?'}</span>
            <div className="keuzes" role="group" aria-labelledby="wanneer-label">
              {snelDagen.map(d => (
                <button type="button" key={d} className={'keuze' + (dag === d && !toonDatum ? ' aan' : '')}
                  aria-pressed={dag === d && !toonDatum} onClick={() => kies(d)}>{dagLabel(d, vandaag)}</button>
              ))}
              <button type="button" className={'keuze' + (toonDatum || andereDag ? ' aan' : '')} aria-pressed={toonDatum || andereDag}
                onClick={() => { zetToonDatum(true); if (dag === 'ooit') zetDag(plusDagen(vandaag, 3)); }}>
                {andereDag && !toonDatum ? dagLabel(dag as Datum, vandaag) : 'Andere dag'}
              </button>
              {soort === 'taak' && !(taakReeks && bereik === 'reeks') && (
                <button type="button" className={'keuze' + (dag === 'ooit' ? ' aan' : '')} aria-pressed={dag === 'ooit'}
                  onClick={() => kies('ooit')}>Ooit</button>
              )}
            </div>
            {(toonDatum || andereDag) && dag !== 'ooit' && (
              <label className="veld-sub">
                <span className="sr-only">Datum</span>
                <input type="date" id="item-datum" value={dag} onChange={e => { zetDag(e.target.value); setFoutWeg(); }}
                  aria-label="Datum" aria-invalid={fout?.veld === 'dag'} />
              </label>
            )}
            {fout?.veld === 'dag' && <span className="veld-fout">{fout.tekst}</span>}
          </div>
        )}

        {soort === 'afspraak' && (
          <div className="veld">
            <span className="veld-label" id="tijd-label">Hoe laat?</span>
            <div className="keuzes" role="group" aria-labelledby="tijd-label">
              <button type="button" className={'keuze' + (start === '' && !andereTijd ? ' aan' : '')}
                aria-pressed={start === '' && !andereTijd} onClick={() => kiesTijd('')}>Hele dag</button>
              {SNELLE_TIJDEN.map(t => (
                <button type="button" key={t} className={'keuze' + (start === t && !andereTijd ? ' aan' : '')}
                  aria-pressed={start === t && !andereTijd} onClick={() => kiesTijd(t)}>{t}</button>
              ))}
              <button type="button" className={'keuze' + (andereTijd ? ' aan' : '')} aria-pressed={andereTijd}
                onClick={() => { zetAndereTijd(true); focusNa.current = startVeld; setFoutWeg(); }}>Andere tijd</button>
            </div>
            {(andereTijd || toonEind) && (
              <div className="tijden">
                {andereTijd && (
                  <label><span className="tijd-label">Van</span>
                    <input ref={startVeld} type="time" id="item-start" value={start} onChange={e => { zetStart(e.target.value); setFoutWeg(); }} />
                  </label>
                )}
                {toonEind && (
                  <label><span className="tijd-label">Tot</span>
                    <input ref={eindVeld} type="time" id="item-eind" value={eind} onChange={e => { zetEind(e.target.value); setFoutWeg(); }}
                      aria-invalid={fout?.veld === 'tijd'} />
                  </label>
                )}
              </div>
            )}
            {start !== '' && !toonEind && (
              <button type="button" className="tekstknop" onClick={() => { zetToonEind(true); focusNa.current = eindVeld; }}>
                + Eindtijd
              </button>
            )}
            {fout?.veld === 'tijd' && <span className="veld-fout">{fout.tekst}</span>}
          </div>
        )}

        {soort !== 'boodschap' && (
          <div className="veld">
            <span className="veld-label">{soort === 'afspraak' ? 'Voor wie?' : 'Wie pakt het op?'} <span className="optioneel">(optioneel)</span></span>
            {keuzeWie(soort === 'taak')}
          </div>
        )}

        {toonTaakHerhaling && (
          <TaakHerhaling keuze={taakHerhaal} dag={dag === 'ooit' ? null : dag} vandaag={vandaag}
            kies={k => { zetTaakHerhaal(k); if (k.soort !== 'geen' && dag === 'ooit') zetDag(vandaag); setFoutWeg(); }} />
        )}

        {soort === 'afspraak' && !meerOpen && (
          <button type="button" className="meer-knop" aria-expanded={false}
            onClick={() => { zetMeerOpen(true); focusNa.current = plekVeld; }}>
            <span>Meer opties</span>
            <small>{['Waar', toonHerhaling && 'Herhalen', kanPriveKiezen && 'Privé'].filter(Boolean).join(' · ')}</small>
          </button>
        )}
        {soort === 'afspraak' && meerOpen && (
          <>
            <label className="veld">
              <span className="veld-label">Waar? <span className="optioneel">(optioneel)</span></span>
              <input ref={plekVeld} id="item-plek" value={plek} onChange={e => zetPlek(e.target.value)} autoComplete="off" maxLength={80} />
            </label>
            {toonHerhaling && herhalen}
            {kanPriveKiezen && priveSchakel}
          </>
        )}

        {metVakantie && soort !== 'afspraak' && (
          <div className="veld">
            <span className="veld-label" id="vakantie-label">Vakantie</span>
            <div className="keuzes" role="group" aria-labelledby="vakantie-label">
              {kiesbareVakanties(staat.vakanties ?? [], vandaag, vakantieKeuze).map(x => (
                <button type="button" key={x.id} className={'keuze' + (vakantieKeuze === x.id ? ' aan' : '')} aria-pressed={vakantieKeuze === x.id}
                  onClick={() => { if (soort === 'boodschap' && !vakantieKeuze) zetLaterKeuze(true); zetVakantieKeuze(x.id); }}>{x.naam}</button>
              ))}
              <button type="button" className={'keuze' + (!vakantieKeuze ? ' aan' : '')} aria-pressed={!vakantieKeuze}
                onClick={() => zetVakantieKeuze(null)}>Geen</button>
            </div>
          </div>
        )}
        {metVakantie && soort === 'boodschap' && (
          <div className="veld">
            <span className="veld-label" id="lijst-label">Op de lijst</span>
            <div className="keuzes" role="group" aria-labelledby="lijst-label">
              <button type="button" className={'keuze' + (!laterKeuze ? ' aan' : '')} aria-pressed={!laterKeuze} onClick={() => zetLaterKeuze(false)}>Nu te kopen</button>
              <button type="button" className={'keuze' + (laterKeuze ? ' aan' : '')} aria-pressed={laterKeuze} onClick={() => zetLaterKeuze(true)}>Later nodig</button>
            </div>
          </div>
        )}

        <button type="submit" className="knop breed" onClick={bewaar} disabled={bezig}>
          {herinvoerId ? 'Opslaan' : !bestaand ? 'Toevoegen' : inReeks ? (bereik === 'reeks' ? 'Hele reeks opslaan' : 'Alleen deze opslaan') : 'Opslaan'}
        </button>
        {bestaand?.soort === 'boodschap' && !bestaand.afgevinkt && (
          // Dezelfde boodschap, alleen een andere lijst ("Later nodig" of "Nu te kopen").
          <button type="button" className="knop breed stil" disabled={!!bestaand.sync}
            onClick={() => { app.boodschapLater(bestaand, !bestaand.later); sluit(); }}>
            {bestaand.later ? 'Nu te kopen' : 'Naar Later nodig'}
          </button>
        )}
        {bestaand && (
          <button type="button" className="knop breed gevaar" onClick={verwijder}>
            {inReeks ? (bereik === 'reeks' ? 'Hele reeks verwijderen' : 'Alleen deze verwijderen') : 'Verwijderen'}
          </button>
        )}
      </form>
    </Venster>
  );
}
