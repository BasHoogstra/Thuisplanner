// De gegevens van het Overzicht, voor alle indelingen gelijk (UX-upgrade 2027, fase 2). Een indeling kiest alleen wat waar
// staat; welke afspraken en taken meetellen, "Bezet", en welke onderdelen iemand verborgen heeft, wordt hier één keer bepaald.
import { useApp, type AgendaStand } from '../../lib/context';
import { begroeting, korteDag, plusDagen } from '../../lib/datum';
import { aankomendeDag, bijzondereDagen, takenBuiten } from '../../lib/overzicht';
import { TAAKWEERGAVE_STANDAARD, vakantieVoorVandaag } from '../../lib/vakantie';
import {
  achterstand, afgerondVandaag, afsprakenOp, isVoorbij, komendeAfspraken, meedenker, openBoodschappen, samenvatting,
  takenOverzicht, takenVandaag, type TaakGroep,
} from '../../lib/vandaag';
import type { Datum, Taak } from '../../lib/types';
import { STANDAARD } from '../../lib/voorkeuren';

const TAKEN_MAX = 5;

/** "Vandaag", "Morgen", anders "vr 27". */
export function dagKort(d: Datum, vandaag: Datum): string {
  return d === vandaag ? 'Vandaag' : d === plusDagen(vandaag, 1) ? 'Morgen' : korteDag(d);
}

/** Het label op een taak: te laat (met hoe lang), niets voor vandaag, anders de dag of "geen datum". */
export function taakLabel(t: Taak, groep: TaakGroep, vandaag: Datum): string | undefined {
  if (groep === 'te-laat') return achterstand(t, vandaag);
  if (groep === 'vandaag') return undefined;
  return t.datum ? dagKort(t.datum, vandaag) : 'geen datum';
}

export function useOverzicht() {
  const app = useApp();
  const { staat, vandaag, nu, uur, huishouden, lid } = app;
  const { items } = staat;
  const afsprakenVandaag = afsprakenOp(items, vandaag);
  const komend = komendeAfspraken(items, vandaag, nu);
  const eerste = komend.eerst[0];
  const taken = takenVandaag(items, vandaag);
  // P7c: een vakantietaak zonder datum staat er pas vanaf haar moment, en niet meer na de vakantie (via taakGroep).
  const opties = { vakanties: staat.vakanties, weergave: TAAKWEERGAVE_STANDAARD.overzicht };
  const eigen = app.voorkeuren?.voorkeuren ?? STANDAARD;
  const overzicht = takenOverzicht(items, vandaag, TAKEN_MAX, opties), klaar = afgerondVandaag(items, vandaag);
  const boodschappen = openBoodschappen(items), vakantie = vakantieVoorVandaag(staat.vakanties, vandaag);
  const aankomend = aankomendeDag(items, vandaag, huishouden.ik);
  return {
    /** Er is echt niets om te laten zien (ook niets wat iemand verborgen heeft): dan een uitnodiging om te beginnen. */
    niets: ![afsprakenVandaag, komend.eerst, komend.heleDag, overzicht.zichtbaar, klaar, boodschappen].some(l => l.length) && !vakantie && !aankomend,
    /** De eerste bijzondere dag na vandaag, bijvoorbeeld een verjaardag over vijf dagen. */
    aankomend,
    app, vandaag, nu, ik: huishouden.ik,
    naam: lid(huishouden.ik)?.naam ?? '',
    groet: begroeting(uur),
    samenvatting: samenvatting(afsprakenVandaag.length, taken.length, afsprakenVandaag.filter(a => isVoorbij(a, nu)).length),
    /** Alle afspraken van vandaag, ook wat al geweest is. */
    afsprakenVandaag,
    komend,
    /** De eerstvolgende afspraak als die vandaag is: de enige nadruk (besluit 19). */
    nadruk: eerste && eerste.datum === vandaag ? eerste.afspraak : undefined,
    morgen: afsprakenOp(items, plusDagen(vandaag, 1)),
    bijzonder: bijzondereDagen(items, vandaag, huishouden.ik),
    /** Open taken van vandaag en wat te laat is. */
    taken,
    overzicht,
    /** Wat er na vandaag nog open staat, per groep (voor indelingen die alles van vandaag al tonen). */
    restNaVandaag: takenBuiten(items, vandaag, [vandaag], opties),
    /** Hetzelfde voor een reeks getoonde dagen (Weekplanner). */
    restBuiten: (dagen: Datum[]) => takenBuiten(items, vandaag, dagen, opties),
    klaar,
    boodschappen,
    signaal: meedenker(items, vandaag, staat.weggeklikt, huishouden.ik),
    vakantie,
    // Besluit 20: welke onderdelen dit account wil zien. Verbergen is niet verwijderen: alles blijft in de Agenda en bij
    // Boodschappen. De kop met de samenvatting blijft altijd staan.
    toon: eigen.overzicht,
    // De link "Agenda" volgt de eigen standaardweergave (besluit 20); de takenweergave past daar niet, dan de maand.
    agendaWeergave: eigen.agendaWeergave === 'taken' ? 'maand' as const : eigen.agendaWeergave,
    // Elke doorklik vanaf het Overzicht (de koppen, de telregels en de regel "Hele dag") toont het hele gezin, zoals het
    // Overzicht zelf: een eerder gekozen persoonsfilter in de Agenda wordt gewist (review PR #55/#56). Gewone navigatie via
    // de navigatiebalk laat het filter staan.
    naarAgenda: (stand: Partial<AgendaStand>) => { app.zetAgenda({ ...stand, filter: null }); app.gaNaar('agenda'); },
  };
}
export type Overzicht = ReturnType<typeof useOverzicht>;
