// De centrale + (Plus Designlab, variant B; regels in docs/thuisplanner-snelinvoer.md §4 en §10). Een compact zwevend
// venster: vrije invoer met daaronder je eigen snelacties. Zodra je typt, maken de snelacties plaats voor één rustige kaart
// met wat Thuisplanner begrijpt. Toevoegen verwerkt het meteen, zonder bevestigingsscherm; alleen bij twijfel of als er iets
// nodigs ontbreekt, komt er eerst één vraag. Privé staat bij een afspraak altijd in beeld.
import { metMensen } from '../lib/mensen';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { useApp, type Soort } from '../lib/context';
import { dagLabel } from '../lib/datum';
import { OPSLAAN_MISLUKT, useEenKeer } from '../lib/een-keer';
import { DatumKeuze, TijdKeuze, WieKeuze } from './Keuzepanelen';
import { betekenis } from '../lib/betekenis';
import { FREQUENTIES, herhalingTekst } from '../lib/herhaling';
import { nieuwId } from '../lib/store';
import { isBoodschap, isTaak } from '../lib/vandaag';
import { kiesbareVakanties, periode, vakantiesVoorBoodschap } from '../lib/vakantie';
import type { Afspraak, Datum, Frequentie, LidId, Taak } from '../lib/types';
import { begrijp, sleutelVan, type Onderdeel } from '../lib/zin';
import { begrijpNotitie, HINT, notitiesAan } from '../lib/notitie';
import { markeer } from '../lib/markering';
import { useZichtbaarScherm } from '../lib/scherm';
import { bewaarSnelacties, leerNaam, leerSoort, leesGeheugen, leesSnelacties, SNELACTIES, wisGeheugen, type SnelactieId } from '../lib/plus';
import { IcAgenda, IcBijlage, IcBoodschappen, IcFormulier, IcNotitie, IcPijl, IcSlot, IcSluit, IcTerug, IcVink, IcVonk } from './Iconen';
import { SnelactiesKiezen, SnelactieTegels } from './Snelacties';
import { useSpullen } from '../lib/spullen/opslag';
import { herkenIntentie } from '../lib/intentie';
import { beantwoordSpullen } from '../lib/vraag/spullen';
import { AntwoordKaart, BijlageKeuze } from './AntwoordKaart';
import { useVensterGedrag } from './Venster';

/** De snelacties die in dit venster zelf verdergaan met vrije invoer. */
type InvoerActie = 'boodschappen' | 'agenda' | 'taken' | 'verjaardagen';
type Beeld = 'begin' | 'kiezen' | 'documenten' | InvoerActie;
const ACTIE: Record<InvoerActie, { soort?: Soort; titel: string; uitleg: string; plaats: string; voorbeelden: string[] }> = {
  boodschappen: { soort: 'boodschap', titel: 'Boodschappen', uitleg: 'Meer tegelijk kan: zet er een komma tussen.', plaats: 'Wat moet er gekocht worden?', voorbeelden: ['Melk, brood en kaas'] },
  agenda: { soort: 'afspraak', titel: 'Agenda', uitleg: 'Schrijf erbij wanneer het is, en met wie.', plaats: 'Wat staat er te gebeuren?', voorbeelden: ['Tandarts morgen om 15:00'] },
  taken: { soort: 'taak', titel: 'Taken', uitleg: 'Een dag of een naam erbij mag, maar hoeft niet.', plaats: 'Wat moet er gebeuren?', voorbeelden: ['Container morgen aan de weg'] },
  verjaardagen: { titel: 'Verjaardagen', uitleg: 'Van wie, en op welke dag? Hij komt elk jaar terug.', plaats: 'Bijvoorbeeld: Oma 12 maart', voorbeelden: [] },
};
const JARIG = /(^|\s)(jarig|verjaardag)\b/i;

const NAAM: Record<Soort, string> = { afspraak: 'Afspraak', taak: 'Taak', boodschap: 'Boodschap' };

/** Wat "Alles invullen" aan het formulier meegeeft. */
export interface Voorinvulling {
  soort: Soort;
  titel: string;
  datum: Datum | null;
  start?: string;
  eind?: string;
  wie: LidId[];
  plek?: string;
  prive: boolean;
  herhaling?: { freq: Frequentie; tot: Datum | null };
  /** F8: de gekozen vakantie (taak of boodschap) en, bij een boodschap, Later nodig of Nu te kopen. */
  vakantieId?: string;
  later?: boolean;
}

/** Wat de gebruiker met een knop koos (wint van de zin). `null` bij datum, tijd of vakantie: bewust leeg. */
interface Keuze { soort?: Soort; datum?: Datum | null; start?: string | null; wie?: LidId[]; prive?: boolean; vakantie?: string | null; later?: boolean }
type Paneel = 'soort' | 'datum' | 'tijd' | 'wie' | 'plek' | 'herhaling' | 'vakantie' | 'lijst' | null;

export function SnelInvoer({ standaard: vanScherm, sluit, allesInvullen, eigenVenster, terugNaar }: {
  standaard?: { soort?: Soort; datum?: Datum };
  terugNaar?: HTMLElement | null;
  sluit: () => void;
  allesInvullen: (v: Voorinvulling) => void;
  /** Een snelactie met een eigen venster. */
  eigenVenster: (welk: 'spul' | 'vakantie') => void;
}) {
  const app = useApp();
  const { vandaag, huishouden, staat } = app;
  const ik = huishouden.ik, toestel = !!app.lokaal;
  const [beeld, zetBeeld] = useState<Beeld>('begin');
  const actie = beeld === 'boodschappen' || beeld === 'agenda' || beeld === 'taken' || beeld === 'verjaardagen' ? ACTIE[beeld] : null;
  const [snelacties, zetSnelacties] = useState(() => leesSnelacties(ik, toestel));
  const [onthouden, zetOnthouden] = useState(() => leesGeheugen(ik, toestel));
  // Een antwoord op "Bedoel je Lynn?" geldt meteen in dit venster, maar wordt pas onthouden als er iets is opgeslagen dat niet
  // privé is: van een privé-afspraak, of van een zin die je weggooit, blijft niets achter.
  const [namen, zetNamen] = useState<{ woord: string; lid: LidId | null }[]>([]);
  const geheugen = useMemo(() => ({ ...onthouden, naam: { ...onthouden.naam, ...Object.fromEntries(namen.map(n => [sleutelVan(n.woord), n.lid])) } }), [onthouden, namen]);
  const kiesNaam = (woord: string, lid: LidId | null) => zetNamen(x => [...x.filter(n => n.woord !== woord), { woord, lid }]);
  const [tekst, zetTekst] = useState('');
  // Opslaan lukte niet (offline, of de server weigerde): de zin blijft staan, met deze uitleg (vervolg op #140).
  const [mislukt, zetMislukt] = useState(false);
  // Lukte maar een deel van "melk, kaas", dan stuurt opnieuw proberen alleen de rest (zolang de zin niet veranderde): wat al
  // op de lijst kwam, wordt niet nog eens verstuurd (dat zou een net afgevinkte boodschap weer open zetten).
  const [rest, zetRest] = useState<{ tekst: string; namen: string[] } | null>(null);
  const [keuze, zetKeuze] = useState<Keuze>({});
  const [negeer, zetNegeer] = useState<Set<Onderdeel>>(new Set());
  const [paneel, zetPaneel] = useState<Paneel>(null);
  // Aanpassen: de regels om te corrigeren, pas op verzoek. Afgewezen: een vraag die met Nee is beantwoord.
  const [aanpassen, zetAanpassen] = useState(false);
  const [afgewezen, zetAfgewezen] = useState<Set<string>>(new Set());
  const [toonAlleVakanties, zetToonAlleVakanties] = useState(false);
  // Notities (besluit 22): nooit vanzelf. Op het scherm Notities begint de + als notitie; een andere soort kiezen kan.
  const [alsNotitie, zetAlsNotitie] = useState(() => notitiesAan(app) && window.location.hash.startsWith('#/notities'));
  const [notitiePrive, zetNotitiePrive] = useState(false);
  // Vragen (docs/thuisplanner-spullen-documenten.md §13): alleen als Spullen & documenten er is (nu: de demo). Zonder
  // spullen-opslag werkt de + precies zoals voorheen. "Toch toevoegen" zet de vraag terug naar de gewone kaart.
  const sp = useSpullen();
  const [alsActie, zetAlsActie] = useState(false);
  const [gekozenSpul, zetGekozenSpul] = useState<string | undefined>(undefined);
  const veld = useRef<HTMLTextAreaElement>(null);
  const spiegel = useRef<HTMLDivElement>(null);
  const vel = useRef<HTMLDivElement>(null);
  useVensterGedrag(vel, sluit, terugNaar);
  const zichtbaar = useZichtbaarScherm();
  // Openen en direct typen; ook na een snelactie. In een beeld zonder veld gaat de focus naar het venster zelf.
  useEffect(() => { (veld.current ?? vel.current)?.focus(); }, [beeld]);
  // Een melding van een vorige toevoeging mag een nieuwe invoer nooit hinderen: weg zodra de + opent.
  const openMelding = useRef(staat.melding?.id);
  useEffect(() => { if (openMelding.current != null) app.meldingWeg(openMelding.current); }, [app]);
  // Het veld groeit mee tot drie regels, zodat je je hele zin ziet.
  useEffect(() => {
    const el = veld.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
    if (spiegel.current) spiegel.current.scrollTop = el.scrollTop;
  }, [tekst, beeld]);

  const bekend = useMemo(() => staat.items.filter(isBoodschap).map(b => b.naam), [staat.items]);
  // F8: alleen lopende en komende vakanties zijn te kiezen (en te herkennen).
  const kiesbaar = useMemo(() => kiesbareVakanties(staat.vakanties ?? [], vandaag), [staat.vakanties, vandaag]);
  const vakanties = useMemo(() => kiesbaar.map(x => ({ id: x.id, naam: x.naam })), [kiesbaar]);
  const zinCtx = useMemo(() => ({ vandaag, leden: huishouden.leden, bekendeBoodschappen: bekend, standaard: vanScherm, vakanties, geleerd: geheugen }),
    [vandaag, huishouden.leden, bekend, vanScherm, vakanties, geheugen]);
  // Een snelactie is een eigen keuze voor de soort en gaat dus vóór wat de zin doet vermoeden; op de kaart is ze te wijzigen.
  // Bij Verjaardagen hoef je het woord niet te typen ("Oma 12 maart"); de naam van een gezinslid blijft in de titel staan.
  const vulAan = beeld === 'verjaardagen' && !!tekst.trim() && !JARIG.test(tekst);
  const v = useMemo(() => {
    const uit = begrijp(vulAan ? `Verjaardag ${tekst.trim()}` : tekst, zinCtx, { soort: keuze.soort ?? actie?.soort, viaActie: !keuze.soort && !!actie?.soort, negeer: beeld === 'verjaardagen' ? new Set([...negeer, 'wie' as const]) : negeer });
    return vulAan ? { ...uit, onderdeelPerWoord: uit.onderdeelPerWoord.slice(1) } : uit;
  }, [tekst, vulAan, beeld, zinCtx, keuze.soort, actie, negeer]);
  // Agenda 2.0, B: wat herkend is, licht op onder de getypte letters. Wat je zelf koos (een andere dag, tijd, persoon of
  // vakantie), komt niet meer uit de zin: dat licht dan niet op.
  const stukken = useMemo(() => markeer(tekst, v), [tekst, v]);

  // Wat er bewaard wordt: de zin, met daarboven wat de gebruiker koos.
  const soort = v.soort;
  // "notitie …: …" of de gekozen soort Notitie; een andere gekozen soort of een snelactie wint weer.
  const notitie = notitiesAan(app) && keuze.soort === undefined && !actie ? begrijpNotitie(tekst, alsNotitie) : null;
  const datum = keuze.datum !== undefined ? keuze.datum : v.datum;
  const start = keuze.start !== undefined ? keuze.start ?? undefined : v.start;
  const eind = keuze.start !== undefined ? undefined : v.eind;
  const wie = keuze.wie ?? v.wie;
  const gekozen = new Set<Onderdeel>([
    ...(keuze.datum !== undefined ? ['datum' as const] : []), ...(keuze.start !== undefined ? ['tijd' as const] : []),
    ...(keuze.wie !== undefined ? ['wie' as const] : []), ...(keuze.vakantie !== undefined ? ['vakantie' as const] : []),
    ...(keuze.prive !== undefined ? ['prive' as const] : [])]);
  const prive = soort === 'afspraak' && (keuze.prive ?? v.prive);
  // Vakantie: alleen bij een taak of boodschap; een eigen keuze wint van de zin. Bij twijfel (twee vakanties met
  // dezelfde naam) wordt niets vanzelf gekoppeld: eerst kiezen, of terugzetten in de titel.
  const kanVakantie = soort !== 'afspraak';
  const vakantieId = kanVakantie ? (keuze.vakantie !== undefined ? keuze.vakantie : v.vakantie) : null;
  const vakantie = vakantieId ? kiesbaar.find(x => x.id === vakantieId) : undefined;
  const twijfel = kanVakantie && keuze.vakantie === undefined && v.vakantieKeuze.length > 0;
  // Boodschap: standaard Later nodig met een vakantie, anders Nu te kopen; de knop wint.
  const later = soort === 'boodschap' && (keuze.later ?? !!vakantieId);
  const leeg = !tekst.trim();
  // "Luiers halen vanmiddag": een boodschap kan nog geen dag hebben. Dan kiest de gebruiker, en dat onthouden we.
  const metDag = v.meldingen.some(m => m.soort === 'boodschap-dag') && keuze.soort === undefined && !v.geleerd
    ? begrijp(tekst, zinCtx, { soort: 'taak', negeer }).datum : null;
  const geenTitel = v.meldingen.some(m => m.soort === 'geen-titel');
  const meldingen = v.meldingen.filter(m => m.soort !== 'geen-titel' && (m.soort !== 'vakantie-twijfel' || twijfel));
  // Wat er met bestaande items gebeurt, vooraf in gewone taal (één item: niets dubbel).
  const sleutel = (s: string) => s.trim().toLocaleLowerCase('nl');
  const vooraf: string[] = [];
  if (!leeg && soort === 'boodschap') {
    for (const naam of v.boodschappen) {
      const b = staat.items.filter(isBoodschap).find(x => sleutel(x.naam) === sleutel(naam) && !x.afgevinkt);
      if (!b) continue;
      const voor = vakantiesVoorBoodschap(b.id, staat.koppelingen ?? [], staat.vakanties ?? [], vandaag).map(x => x.naam);
      const bij = voor.length ? ` voor ${voor.join(' en ')}` : '';
      if (b.later && !later) vooraf.push(`${b.naam} staat bij Later nodig${bij}; hij gaat naar Nu te kopen.`);
      else if (b.later) vooraf.push(`${b.naam} staat al bij Later nodig${bij}${vakantie && !voor.includes(vakantie.naam) ? `; hij komt er ook voor ${vakantie.naam} bij` : ''}.`);
      else if (later) vooraf.push(`${b.naam} staat al bij Nu te kopen en blijft daar${vakantie ? `; hij komt er ook voor ${vakantie.naam} bij` : ''}.`);
    }
  }
  if (!leeg && soort === 'taak' && vakantie && staat.items.filter(isTaak).some(t => !t.klaar && t.vakantieId === vakantie.id && sleutel(t.titel) === sleutel(v.titel))) {
    vooraf.push(`"${v.titel}" staat al bij de voorbereidingen van ${vakantie.naam}. Toevoegen kan toch.`);
  }
  const intentie = useMemo(() => (sp ? herkenIntentie(tekst) : { soort: 'actie' as const }), [sp, tekst]);
  const antwoord = useMemo(() => (sp && !alsActie ? beantwoordSpullen(intentie, sp.gegevens, vandaag, { gekozen: gekozenSpul, taken: staat.items.filter(isTaak) }) : null),
    [sp, alsActie, intentie, vandaag, gekozenSpul, staat.items]);
  const onduidelijk = !!sp && !alsActie && intentie.soort === 'onduidelijk';
  const alsVraagKaart = !leeg && !notitie && (!!antwoord || onduidelijk);
  // Een andere zin: een eerder gekozen spul geldt niet meer.
  useEffect(() => { zetGekozenSpul(undefined); }, [tekst]);
  useEffect(() => { if (leeg) zetAlsActie(false); }, [leeg]);
  const aanname = (o: 'soort' | 'datum') => v.aangenomen.includes(o) && (o === 'soort' ? keuze.soort === undefined : keuze.datum === undefined);
  // Een afspraak zonder dag: vandaag aannemen kan alleen als dat tijdstip nog komt. Anders ontbreekt er iets wezenlijks.
  const mistDag = soort === 'afspraak' && !leeg && aanname('datum') && !vanScherm?.datum
    && (JARIG.test(tekst) || beeld === 'verjaardagen' || (!v.herhaling && (!start || start <= app.nu)));
  const lid = (id: LidId) => huishouden.leden.find(l => l.id === id);
  const kies = (k: Keuze) => { zetKeuze(x => ({ ...x, ...k })); zetPaneel(null); };
  const terugInTitel = (o: Onderdeel) => {
    zetNegeer(n => new Set([...n, o]));
    if (o === 'datum') zetKeuze(x => ({ ...x, datum: undefined }));
    if (o === 'tijd') zetKeuze(x => ({ ...x, start: undefined }));
    if (o === 'wie') zetKeuze(x => ({ ...x, wie: undefined }));
    if (o === 'vakantie') zetKeuze(x => ({ ...x, vakantie: undefined }));
    zetPaneel(null);
  };

  // Wat nog verstuurd moet worden: na een deels geslaagde poging alleen de rest, ook als je doorgaat in het formulier.
  const nogTeDoen = rest?.tekst === tekst ? rest.namen : v.boodschappen;
  function voorinvulling(): Voorinvulling {
    // Leeg veld: het formulier zoals het was (een afspraak, of wat de knop in de Agenda meegaf); je kiest daar zelf de soort.
    if (leeg) return { soort: actie?.soort ?? vanScherm?.soort ?? 'afspraak', titel: '', datum: vanScherm?.datum ?? null, wie: [], prive: false,
      ...(beeld === 'verjaardagen' ? { herhaling: { freq: 'jaarlijks' as const, tot: null } } : {}) };
    return { soort, titel: soort === 'boodschap' ? nogTeDoen.join(', ') : v.titel, datum, start, eind, wie, plek: v.plek, prive, herhaling: v.herhaling,
      // Alleen als er iets te bewaren is: een gewone boodschap of taak opent het formulier zoals altijd.
      ...(vakantieId ? { vakantieId } : {}), ...(soort === 'boodschap' && (vakantieId || later) ? { later } : {}) };
  }

  // Wacht op het antwoord, één keer tegelijk; pas als alles veilig is, sluit het vel.
  const { bezig, bewaar: toevoegen } = useEenKeer(opslaan);
  async function opslaan() {
    if (notitie) {
      if (!notitie.titel) { veld.current?.focus(); return; }
      const id = await app.notitieToevoegen({ titel: notitie.titel, regels: notitie.regels, zichtbaarheid: notitiePrive ? 'prive' : 'huishouden' });
      if (!id) { zetMislukt(true); return; }   // niet (helemaal) opgeslagen: de invoer blijft staan
      sluit();
      return;
    }
    // Een vraag voegt niets toe: het antwoord staat op de kaart (een actie erbij kies je daar zelf).
    if (!kanToevoegen) { veld.current?.focus(); return; }
    if (soort === 'boodschap') {
      // Dezelfde handeling als op de Boodschappen- en vakantiepagina: één item, eventueel gekoppeld.
      const namen = nogTeDoen;
      const niet = vakantieId || later ? await app.voegBoodschappenToe(namen, vakantieId ?? undefined, later)
        : await app.voegBoodschappenToe(namen);   // een gewone boodschap: precies zoals altijd
      if (niet.length) { zetRest({ tekst, namen: niet }); zetMislukt(true); return; }
    } else if (soort === 'taak') {
      const t: Taak = { id: nieuwId('t'), soort: 'taak', titel: v.titel, datum, ...metMensen(undefined, wie), klaar: false, klaarOp: null,
        ...(vakantie ? { vakantieId: vakantie.id } : {}) };
      const niet = await app.toevoegen([t], vakantie ? `${v.titel} staat bij de voorbereidingen van ${vakantie.naam}`
        : datum ? `${v.titel} staat op de takenlijst` : `${v.titel} staat op de lijst voor later`);
      if (niet.length) { zetMislukt(true); return; }
    } else {
      const d = datum ?? vandaag;
      const a: Afspraak = {
        id: nieuwId('a'), soort: 'afspraak', titel: v.titel, datum: d, start, eind: start ? eind : undefined, plek: v.plek, wie,
        eigenaar: huishouden.ik, zichtbaarheid: prive ? 'prive' : 'huishouden',
        herhaling: v.herhaling ? { freq: v.herhaling.freq, tot: v.herhaling.tot, uitzonderingen: [] } : undefined,
      };
      const wanneer = `${dagLabel(d, vandaag).toLowerCase()}${start ? ' ' + start : ''}`;
      const niet = await app.toevoegen([a], a.herhaling ? `${v.titel} staat in de agenda (${herhalingTekst(d, a.herhaling).toLowerCase()})` : `${v.titel} staat in de agenda (${wanneer})`);
      if (niet.length) { zetMislukt(true); return; }
    }
    // Alleen een uitdrukkelijke keuze telt, en nooit de omschrijving van iets dat privé is.
    if (!prive) {
      if (keuze.soort) leerSoort(ik, v.sleutel, keuze.soort, toestel);
      const woorden = new Set(tekst.split(/\s+/).map(sleutelVan));   // alleen namen die er nog staan
      for (const n of namen) if (woorden.has(sleutelVan(n.woord))) leerNaam(ik, n.woord, n.lid, toestel);
    }
    sluit();
  }

  // ---- De kaart: wat Thuisplanner begrijpt, in gewone taal (lib/betekenis.ts). ----
  const b = betekenis({
    soort, titel: v.titel, boodschappen: v.boodschappen, datum, datumAangenomen: aanname('datum'), start, eind,
    wie: wie.map(id => lid(id)?.naam ?? '?'), plek: v.plek, herhaling: v.herhaling, vakantie: vakantie?.naam, later, vandaag,
  });
  const wieLabel = wie.length ? wie.map(id => lid(id)?.naam ?? '?').join(', ') : soort === 'afspraak' ? 'Iedereen' : 'Niemand gekozen';
  const tijdLabel = start ? (eind ? `${start}–${eind}` : start) : 'Hele dag';
  const herhaalLabel = v.herhaling ? FREQUENTIES.find(f => f.id === v.herhaling!.freq)?.label ?? 'Herhaalt' : '';

  // Eén vraag tegelijk, alleen bij twijfel; de standaard blijft wat de zin zegt (behalve bij twee gelijke vakanties).
  const middag = v.meldingen.find(m => m.soort === 'middag');
  const noemer = (dag: Datum) => dagLabel(dag, vandaag).toLowerCase();
  const vraag: { tekst: string; keuzes: { label: string; aan?: boolean; kies: () => void }[]; dag?: boolean } | null =
    metDag ? {
      tekst: 'Een dag bij een boodschap kan nog niet. Wat wil je?',
      keuzes: [
        { label: `Taak voor ${noemer(metDag)}`, kies: () => kies({ soort: 'taak' }) },
        { label: 'Op de boodschappenlijst, zonder dag', kies: () => kies({ soort: 'boodschap' }) },
      ],
    }
    : mistDag ? { tekst: 'Op welke dag?', keuzes: [], dag: true }
    : twijfel ? {
      tekst: 'Voor welke vakantie?',
      keuzes: [
        ...kiesbaar.filter(x => v.vakantieKeuze.includes(x.id)).map(x => ({ label: `${x.naam} (${periode(x, vandaag)})`, kies: () => kies({ vakantie: x.id }) })),
        { label: 'Geen vakantie', kies: () => kies({ vakantie: null }) },
      ],
    }
    : v.suggesties.length ? {
      tekst: `Bedoel je ${v.suggesties[0].naam}?`,
      keuzes: [
        { label: v.suggesties[0].naam, kies: () => kiesNaam(v.suggesties[0].woord, v.suggesties[0].lid) },
        { label: 'Nee', kies: () => kiesNaam(v.suggesties[0].woord, null) },
      ],
    }
    : v.vakantieSuggestie && !afgewezen.has(`vak:${v.vakantieSuggestie.woord}`) ? {
      tekst: `Bedoel je ${v.vakantieSuggestie.naam}?`,
      keuzes: [
        { label: v.vakantieSuggestie.naam, kies: () => zetTekst(t => t.replace(v.vakantieSuggestie!.woord, v.vakantieSuggestie!.naam)) },
        { label: 'Nee', kies: () => zetAfgewezen(a => new Set([...a, `vak:${v.vakantieSuggestie!.woord}`])) },
      ],
    }
    : middag && soort === 'afspraak' && start && keuze.start === undefined && !afgewezen.has('middag') ? {
      tekst: `Bedoel je ${start}?`,
      keuzes: [
        { label: start, aan: true, kies: () => zetAfgewezen(a => new Set([...a, 'middag'])) },
        { label: `${String(Number(start.slice(0, 2)) - 12).padStart(2, '0')}${start.slice(2)}`,
          kies: () => kies({ start: `${String(Number(start.slice(0, 2)) - 12).padStart(2, '0')}${start.slice(2)}` }) },
      ],
    }
    : null;
  // Toelichting: hooguit één regel op de kaart; de rest staat onder Aanpassen. Niets gaat verloren.
  const alsVraag = new Set(['geen-titel', 'vakantie-twijfel', 'middag', ...(metDag ? ['boodschap-dag'] : []), ...(v.suggesties.length ? ['onbekende-naam'] : []), ...(v.vakantieSuggestie ? ['onbekende-vakantie'] : [])]);
  const toelichting = [...(v.geleerd ? [`${NAAM[soort]}, zoals je eerder koos.`] : []), ...meldingen.filter(m => !alsVraag.has(m.soort)).map(m => m.tekst), ...vooraf];

  const opener = (p: Exclude<Paneel, null>) => { zetPaneel(paneel === p ? null : p); };
  const rij = (p: Exclude<Paneel, null>, label: string, waarde: string, inhoud: ReactNode) => (
    <div key={p} className="kaart-rij-blok">
      <button type="button" className="kaart-rij" aria-expanded={paneel === p} aria-label={`${label}: ${waarde}`} onClick={() => opener(p)}>
        <span className="kaart-rij-label">{label}</span>
        <span className="kaart-rij-waarde">{waarde}</span>
        <IcPijl className={'uitklap-pijl' + (paneel === p ? ' open' : '')} />
      </button>
      {paneel === p && <div className="kaart-paneel" ref={el => { el?.scrollIntoView?.({ block: 'nearest' }); }}>{inhoud}</div>}
    </div>
  );
  const nietHerkennen = (o: Onderdeel) => v.herkend.includes(o) && (
    <button type="button" className="tekstknop" onClick={() => terugInTitel(o)}>Niet herkennen</button>
  );
  const [meerVakanties, zetMeerVakanties] = [toonAlleVakanties, zetToonAlleVakanties];
  const vakantieKeuzes = meerVakanties ? kiesbaar : kiesbaar.slice(0, 4);
  const Icoon = soort === 'afspraak' ? IcAgenda : soort === 'taak' ? IcVink : IcBoodschappen;

  // Terug van Notitie naar een van de gewone soorten.
  const kiesSoort = (x: Soort) => { zetAlsNotitie(false); kies({ soort: x }); };
  const notitieKaart = !leeg && notitie && (
    <div className="snel-kaart" aria-live="polite">
      <div className="kaart-hoofd">
        <span className="kaart-icoon taak" aria-hidden="true"><IcNotitie width={20} height={20} /></span>
        <div className="kaart-tekst">
          {notitie.titel ? (
            <>
              <p className="kaart-titel">{notitie.titel}</p>
              <p className="kaart-regel">{notitie.regels.length ? `Notitie · ${notitie.regels.length} ${notitie.regels.length === 1 ? 'regel' : 'regels'}: ${notitie.regels.join(', ')}` : 'Notitie'}</p>
            </>
          ) : <p className="kaart-regel">Hoe heet de notitie?</p>}
          <button type="button" className={'kaart-delen' + (notitiePrive ? ' prive' : '')} aria-pressed={notitiePrive} onClick={() => zetNotitiePrive(x => !x)}>
            {notitiePrive ? <><IcSlot /> Alleen voor jou (privé)</> : 'Gedeeld met het huishouden'}
          </button>
        </div>
      </div>
      <p className="kaart-extra">{HINT}</p>
      <div className="keuzes" role="group" aria-label="Toch iets anders">
        {(['afspraak', 'taak', 'boodschap'] as Soort[]).map(x => <button key={x} type="button" className="keuze" onClick={() => kiesSoort(x)}>{NAAM[x]}</button>)}
      </div>
    </div>
  );

  const kaart = !leeg && (
    <div className="snel-kaart" aria-live="polite">
      <div className="kaart-hoofd">
        <span className={'kaart-icoon ' + soort} aria-hidden="true"><Icoon width={20} height={20} /></span>
        <div className="kaart-tekst">
          {geenTitel
            ? <p className="kaart-regel">{soort === 'boodschap' ? 'Wat moet er gekocht worden?' : 'Wat moet er gebeuren?'}</p>
            : <>
              <p className="kaart-titel">{b.titel}</p>
              <p className="kaart-regel">{mistDag ? 'In de agenda, nog zonder dag' : soort === 'taak' && !vakantie ? `Taak · ${b.regel}` : b.regel}</p>
            </>}
          {soort === 'afspraak' && !geenTitel && (
            // Privé of gedeeld: bij een afspraak altijd in beeld en met één tik te wisselen (snelinvoer §4.4).
            <button type="button" className={'kaart-delen' + (prive ? ' prive' : '')} aria-pressed={prive}
              onClick={() => kies({ prive: !prive })}>
              {prive ? <><IcSlot /> Alleen voor jou (privé)</> : 'Gedeeld met het huishouden'}
            </button>
          )}
        </div>
      </div>
      {toelichting.length > 0 && !aanpassen && <p className="kaart-extra">{toelichting[0]}</p>}
      {vraag && (
        <div className="kaart-vraag" role="group" aria-label={vraag.tekst}>
          <p>{vraag.tekst}</p>
          <div className="keuzes">
            {vraag.keuzes.map(k => <button key={k.label} type="button" className={'keuze' + (k.aan ? ' aan' : '')} onClick={k.kies}>{k.label}</button>)}
          </div>
          {vraag.dag && <DatumKeuze vandaag={vandaag} datum={null} geenDatum={false} kies={d => kies({ datum: d })} kop="Op welke dag" />}
        </div>
      )}
      {!geenTitel && (
        <div className="kaart-acties">
          {/* U2: "boodschappen halen" is een taak; was het toch iets voor de lijst, dan is dat één tik. */}
          {v.boodschappenklus && soort === 'taak' && keuze.soort === undefined && (
            <button type="button" className="tekstknop kaart-aanpassen" onClick={() => kies({ soort: 'boodschap' })}>Toch als boodschap</button>
          )}
          <button type="button" className="tekstknop kaart-aanpassen" aria-expanded={aanpassen}
            onClick={() => { const nu = !aanpassen; zetAanpassen(nu); zetPaneel(null); if (nu) veld.current?.blur(); }}>
            {aanpassen ? 'Klaar' : 'Aanpassen'}
          </button>
        </div>
      )}
      {aanpassen && (
        <div className="kaart-rijen">
          {toelichting.length > 0 && <div className="kaart-toelichting">{toelichting.map(t => <p key={t}>{t}</p>)}</div>}
          {rij('soort', 'Soort', NAAM[soort], (
            <div className="keuzes" role="group" aria-label="Soort">
              {(['afspraak', 'taak', 'boodschap'] as Soort[]).map(x => (
                <button key={x} type="button" className={'keuze' + (x === soort ? ' aan' : '')} aria-pressed={x === soort} onClick={() => kies({ soort: x })}>{NAAM[x]}</button>
              ))}
              {notitiesAan(app) && (
                <button type="button" className="keuze" aria-pressed={false}
                  onClick={() => { zetAlsNotitie(true); zetBeeld('begin'); zetKeuze(x => ({ ...x, soort: undefined })); zetPaneel(null); zetAanpassen(false); }}>Notitie</button>
              )}
            </div>
          ))}
          {soort !== 'boodschap' && rij('datum', 'Wanneer', datum ? dagLabel(datum, vandaag) : 'Geen datum', (
            <><DatumKeuze vandaag={vandaag} datum={datum} geenDatum={soort === 'taak'} kies={d => kies({ datum: d })} />{nietHerkennen('datum')}</>
          ))}
          {soort === 'afspraak' && rij('tijd', 'Hoe laat', tijdLabel, (
            <><TijdKeuze start={start ?? ''} kies={(st, _e, viaVeld) => viaVeld ? zetKeuze(x => ({ ...x, start: st || null })) : kies({ start: st || null })} />{nietHerkennen('tijd')}</>
          ))}
          {soort !== 'boodschap' && rij('wie', soort === 'taak' ? 'Wie' : 'Met wie', wieLabel, (
            <><WieKeuze leden={huishouden.leden} wie={wie} enkel={soort === 'taak'} taak={soort === 'taak'}
              kies={w => soort === 'taak' || !w.length ? kies({ wie: w }) : zetKeuze(x => ({ ...x, wie: w }))} />{nietHerkennen('wie')}</>
          ))}
          {soort === 'afspraak' && v.plek && rij('plek', 'Waar', v.plek, nietHerkennen('plek'))}
          {soort === 'afspraak' && v.herhaling && rij('herhaling', 'Herhalen', herhaalLabel, (
            <><p className="stil-tekst">{herhalingTekst(datum ?? vandaag, { freq: v.herhaling.freq, tot: v.herhaling.tot })}</p>{nietHerkennen('herhaling')}</>
          ))}
          {/* Een ritme dat nog niet kan ("om de week"): de melding staat erboven; hier zijn de woorden terug te zetten in de titel. */}
          {v.ritmeKanNiet && rij('herhaling', 'Herhalen', 'Kan zo nog niet', (
            <><p className="stil-tekst">{`"${v.ritmeKanNiet}" komt niet in de titel. Met Niet herkennen blijven de woorden wel staan.`}</p>{nietHerkennen('herhaling')}</>
          ))}
          {kanVakantie && kiesbaar.length > 0 && rij('vakantie', 'Vakantie', vakantie ? vakantie.naam : twijfel ? 'Kies welke' : 'Geen', (
            <>
              <div className="keuzes" role="group" aria-label="Vakantie">
                {vakantieKeuzes.map(x => {
                  // Bij dezelfde naam: de periode erbij, zodat duidelijk is welke.
                  const dubbel = kiesbaar.filter(y => y.naam.trim().toLowerCase() === x.naam.trim().toLowerCase()).length > 1;
                  return (
                    <button key={x.id} type="button" className={'keuze' + (x.id === vakantieId ? ' aan' : '')} aria-pressed={x.id === vakantieId}
                      onClick={() => kies({ vakantie: x.id })}>{x.naam}{dubbel ? ` (${periode(x, vandaag)})` : ''}</button>
                  );
                })}
                {kiesbaar.length > 4 && !meerVakanties && <button type="button" className="keuze" onClick={() => zetMeerVakanties(true)}>Meer…</button>}
                <button type="button" className={'keuze' + (!vakantieId && !twijfel ? ' aan' : '')} aria-pressed={!vakantieId && !twijfel}
                  onClick={() => kies({ vakantie: null })}>Geen vakantie</button>
              </div>
              {nietHerkennen('vakantie')}
            </>
          ))}
          {soort === 'boodschap' && rij('lijst', 'Lijst', later ? 'Later nodig' : 'Nu te kopen', (
            <div className="keuzes" role="group" aria-label="Lijst">
              <button type="button" className={'keuze' + (!later ? ' aan' : '')} aria-pressed={!later} onClick={() => kies({ later: false })}>Nu te kopen</button>
              <button type="button" className={'keuze' + (later ? ' aan' : '')} aria-pressed={later} onClick={() => kies({ later: true })}>Later nodig</button>
            </div>
          ))}
          <button type="button" className="tekstknop kaart-formulier" onClick={() => allesInvullen(voorinvulling())}>Meer in het formulier</button>
        </div>
      )}
    </div>
  );

  // Enter ("Gereed" op de telefoon) voegt toe; een nieuwe regel is niet nodig.
  const opToets = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) toevoegen(e); };
  const kanToevoegen = notitie ? !!notitie.titel : !leeg && !geenTitel && !twijfel && !metDag && !mistDag && !alsVraagKaart;
  const plekStijl = zichtbaar ? { top: zichtbaar.top, height: zichtbaar.hoogte, bottom: 'auto' } : undefined;
  const mogelijk = SNELACTIES.map(a => a.id).filter(id => sp || (id !== 'spullen' && id !== 'documenten'));
  const kiesActie = (id: SnelactieId) => {
    if (id === 'spullen') eigenVenster('spul');
    else if (id === 'vakantie') eigenVenster('vakantie');
    else { zetKeuze({}); zetBeeld(id); }
  };
  const terug = () => { zetKeuze({}); zetBeeld('begin'); };
  const kop = actie ? actie.titel : beeld === 'kiezen' ? 'Mijn snelacties' : beeld === 'documenten' ? 'Documenten' : 'Iets toevoegen';
  // Voorbeelden om van te leren hoe je het zegt; een vakantie alleen als die er echt is.
  const voorbeelden = actie ? actie.voorbeelden : ['Luiers halen vanmiddag', ...(kiesbaar[0] ? [`Vignet regelen voor ${kiesbaar[0].naam}`] : []), 'Cadeau voor oma'];
  const veeg = useVeegWeg(vel, sluit);

  return (
    <div className={'laag snel-laag' + (zichtbaar?.toetsenbord ? ' met-toetsenbord' : '')} style={plekStijl}
      onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="snel-vel" role="dialog" aria-modal="true" aria-label={kop} ref={vel} tabIndex={-1}>
        <div className="plus-greepvlak" {...veeg}>
          <span className="plus-greep" aria-hidden="true" />
          <div className="plus-kop">
            {beeld !== 'begin' && <button type="button" className="plus-rond" aria-label="Terug" disabled={bezig} onClick={terug}><IcTerug width={18} height={18} /></button>}
            <h2>{kop}</h2>
            <button type="button" className="plus-rond" aria-label="Sluiten" onClick={sluit}><IcSluit width={18} height={18} /></button>
          </div>
        </div>
        {beeld === 'kiezen' ? (
          <SnelactiesKiezen gekozen={snelacties} mogelijk={mogelijk}
            bewaar={lijst => { zetSnelacties(lijst); bewaarSnelacties(ik, lijst, toestel); terug(); }}
            vergeet={Object.keys(geheugen.soort).length + Object.keys(geheugen.naam).length ? () => { wisGeheugen(ik, toestel); zetOnthouden(leesGeheugen(ik, toestel)); zetNamen([]); vel.current?.focus(); } : undefined} />
        ) : beeld === 'documenten' && sp ? <div className="plus-rest"><BijlageKeuze sp={sp} sluit={sluit} /></div> : (
          <>
            {actie && <p className="plus-uitleg">{actie.uitleg}</p>}
            <form className="plus-invoer" onSubmit={toevoegen} noValidate>
              <IcVonk className="plus-vonk" width={22} height={22} />
              <label className="sr-only" htmlFor="snel-zin">Wat wil je toevoegen?</label>
              <div className="snel-zin">
                {/* Alleen beeld: schermlezers horen de kaart. Een vraag ("waar is het paspoort?") of een notitie licht niets op. */}
                <div className="snel-spiegel" aria-hidden="true" ref={spiegel}>
                  {stukken.map((x, i) => x.onderdeel && !notitie && !alsVraagKaart && !gekozen.has(x.onderdeel)
                    ? <mark key={i}>{x.tekst}</mark> : x.tekst)}{'\u200b'}
                </div>
                <textarea ref={veld} id="snel-zin" rows={1} value={tekst} readOnly={bezig} onChange={e => { zetTekst(e.target.value); zetMislukt(false); }} onKeyDown={opToets}
                  onFocus={() => { zetAanpassen(false); zetPaneel(null); }}
                  onScroll={e => { if (spiegel.current) spiegel.current.scrollTop = e.currentTarget.scrollTop; }}
                  autoComplete="off" maxLength={200} enterKeyHint="done"
                  placeholder={actie ? actie.plaats : alsNotitie ? 'Notitie… (titel: regel, regel)' : vanScherm?.soort === 'boodschap' ? 'Wat moet er gekocht worden?' : 'Vertel wat er nodig is…'} />
              </div>
              <div className="plus-hulp">
                {sp && !notitie && <button type="button" className="plus-hulpknop" aria-label="Bijlage: foto of PDF" title="Foto of PDF" disabled={bezig} onClick={() => zetBeeld('documenten')}><IcBijlage /></button>}
                {!(notitie && !leeg) && <button type="button" className="plus-hulpknop" aria-label="Formulier" title="Formulier" disabled={bezig} onClick={() => allesInvullen(voorinvulling())}><IcFormulier /></button>}
              </div>
            </form>
            {mislukt && <p className="veld-fout snel-fout" role="alert">{OPSLAAN_MISLUKT}</p>}
            {/* Zolang de opslag loopt, ligt de invoer vast: een correctie zou anders na het sluiten ongemerkt verdwijnen. */}
            {!leeg && (
              <div className="plus-uitkomst"><fieldset className="invoer-vast" disabled={bezig} inert={bezig} aria-busy={bezig || undefined}>
                {alsVraagKaart ? <AntwoordKaart antwoord={antwoord} vervolgvraag={intentie.soort === 'onduidelijk' ? intentie.vervolgvraag : undefined}
                  kiesSpul={zetGekozenSpul} tochToevoegen={() => { zetAlsActie(true); veld.current?.focus(); }} sluit={sluit} /> : notitie ? notitieKaart : kaart}
              </fieldset></div>
            )}
            <button type="button" className="plus-verstuur" disabled={!kanToevoegen || bezig} onClick={toevoegen}>Toevoegen</button>
            {leeg && (
              <div className="plus-rest">
                {!actie && <SnelactieTegels acties={snelacties.filter(id => mogelijk.includes(id))} kies={kiesActie} aanpassen={() => zetBeeld('kiezen')} />}
                {voorbeelden.length > 0 && (
                  <div className="plus-voorbeelden" role="group" aria-label="Voorbeelden">
                    {voorbeelden.map(x => <button key={x} type="button" className="plus-voorbeeld" onClick={() => { zetTekst(x); veld.current?.focus(); }}><span>{x}</span></button>)}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Omlaag vegen aan de bovenkant sluit het venster. Een tik op een knop daar blijft een tik. */
function useVeegWeg(vel: RefObject<HTMLDivElement | null>, sluit: () => void) {
  const begin = useRef<{ y: number; t: number } | null>(null);
  const zet = (dy: number | null) => { if (vel.current) vel.current.style.transform = dy ? `translateY(${dy}px)` : ''; };
  const klaar = (e: PointerEvent<HTMLElement>) => {
    const b = begin.current;
    begin.current = null;
    zet(null);
    const dy = b ? e.clientY - b.y : 0;
    if (b && e.type === 'pointerup' && (dy > 90 || (dy > 40 && dy / Math.max(1, e.timeStamp - b.t) > .6))) sluit();
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      begin.current = { y: e.clientY, t: e.timeStamp };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (begin.current) zet(Math.max(0, e.clientY - begin.current.y)); },
    onPointerUp: klaar, onPointerCancel: klaar,
  };
}
