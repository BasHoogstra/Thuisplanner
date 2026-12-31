// De profielen van de meldingen (release M1). Een profiel is een knop die de kanalen per onderdeel en per gebeurtenis in één
// keer invult; het wordt niet zelf bewaard. Welk profiel geldt, volgt uit de keuzes; wijkt er iets af, dan zijn het "Mijn
// voorkeuren". Stille uren, pauze, momenten en wat er in een melding staat, blijven bij een wissel zoals ze zijn.
//
// Ook de kanalen en gebeurtenissen die nog geen push kennen (de meldingenlijst, wijzigingen, overzichten) krijgen hier hun
// waarde, zodat een latere release niets hoeft om te zetten. De schermen tonen ze pas als ze echt iets doen.
import { MELDINGEN_STANDAARD, type MeldingSleutel, type Meldingvoorkeuren } from '../voorkeuren';

export type ProfielSleutel = Extract<MeldingSleutel, `meldingen.kanaal.${string}` | `meldingen.gebeurtenis.${string}`>;
export type Profielwaarden = Pick<Meldingvoorkeuren, ProfielSleutel>;
export type Profiel = 'rustig' | 'gebalanceerd' | 'alles';

export const PROFIEL_SLEUTELS = (Object.keys(MELDINGEN_STANDAARD) as MeldingSleutel[])
  .filter((k): k is ProfielSleutel => k.startsWith('meldingen.kanaal.') || k.startsWith('meldingen.gebeurtenis.'));

const kies = (waarde: (k: ProfielSleutel) => string): Profielwaarden =>
  Object.fromEntries(PROFIEL_SLEUTELS.map(k => [k, waarde(k)])) as Profielwaarden;
const isKanaal = (k: string) => k.startsWith('meldingen.kanaal.');

export const PROFIELEN: Record<Profiel, Profielwaarden> = {
  // Alleen wat je niet wilt missen: herinneringen aan afspraken en je taken van vandaag of te laat.
  rustig: {
    ...kies(k => (isKanaal(k) ? 'app' : 'volg')),
    'meldingen.kanaal.boodschappen': 'uit',
    'meldingen.gebeurtenis.agenda.herinnering': 'push',
    'meldingen.gebeurtenis.taken.deadline': 'push',
    'meldingen.gebeurtenis.taken.verlopen': 'push',
  },
  gebalanceerd: kies(k => MELDINGEN_STANDAARD[k]),
  alles: kies(k => (isKanaal(k) ? 'push' : 'volg')),
};

/** Het profiel dat precies bij deze keuzes hoort, of null ("Mijn voorkeuren"). */
export function profielVan(m: Meldingvoorkeuren): Profiel | null {
  return (Object.keys(PROFIELEN) as Profiel[]).find(p => PROFIEL_SLEUTELS.every(k => m[k] === PROFIELEN[p][k])) ?? null;
}

/** Wat in M1 een push kan geven: een onderdeel, of een gebeurtenis daarvan. */
export type Pushkeuze = 'agenda.herinnering' | 'taken.toegewezen' | 'taken.deadline' | 'taken.verlopen' | 'verjaardagen' | 'vakanties';

const sleutelsVan = (p: Pushkeuze) => {
  const [onderdeel, gebeurtenis] = p.split('.');
  return {
    kanaal: `meldingen.kanaal.${onderdeel}` as ProfielSleutel,
    gebeurtenis: gebeurtenis ? `meldingen.gebeurtenis.${p}` as ProfielSleutel : null,
  };
};

/** Gaat dit als push? Dezelfde regel als private.meldingen_push: de afwijking, en anders het kanaal van het onderdeel. */
export function gaatAlsPush(m: Meldingvoorkeuren, p: Pushkeuze): boolean {
  const s = sleutelsVan(p);
  const eigen = s.gebeurtenis ? m[s.gebeurtenis] : 'volg';
  return (eigen === 'volg' ? m[s.kanaal] : eigen) === 'push';
}

/** De ene sleutel en waarde die deze keuze aan- of uitzet. Aan volgt het onderdeel als dat al push is. */
export function zetPush(m: Meldingvoorkeuren, p: Pushkeuze, aan: boolean): [ProfielSleutel, string] {
  const s = sleutelsVan(p);
  if (!s.gebeurtenis) return [s.kanaal, aan ? 'push' : 'uit'];
  return [s.gebeurtenis, !aan ? 'uit' : m[s.kanaal] === 'push' ? 'volg' : 'push'];
}
