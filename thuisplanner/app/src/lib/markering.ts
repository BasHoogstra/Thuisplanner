// Agenda 2.0, B: tijdens het typen lichten de herkende woorden op in de zin. Een laag bovenop lib/zin.ts; de parser zelf
// verandert niet. Opgelicht wordt alleen wat de kaart ook echt gebruikt: per herkend onderdeel lezen we de zin nog eens,
// met dat onderdeel teruggezet in de titel. De woorden die dan in de titel terugkomen, zijn de woorden van dat onderdeel.
// Zo licht "vanmiddag" bij een boodschap niet op (een dag kan daar nog niet), en de namen bij een taak voor twee ook niet.
import { begrijp, type Context, type Onderdeel, type Opties, type Voorstel } from './zin';

export interface Stuk { tekst: string; onderdeel?: Onderdeel }

/** Een woord zonder hoofdletters en leestekens aan de rand: zo vergelijkt het met de titel ("melk," in "Melk, brood"). */
const sleutel = (s: string) => s.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** Welke woorden van de zin (op volgorde) in de titel staan. De titel bestaat uit woorden van de zin, in dezelfde volgorde. */
function inTitel(woorden: string[], titel: string): boolean[] {
  const t = titel.split(/\s+/).map(sleutel).filter(Boolean);
  let j = 0;
  return woorden.map(w => {
    const k = sleutel(w);
    if (k && j < t.length && t[j] === k) { j++; return true; }
    return false;
  });
}

/**
 * De zin in stukken, met bij elk herkend stuk het onderdeel. Witruimte blijft precies zoals getypt, zodat de stukken
 * achter elkaar weer de zin zijn (het scherm legt ze letter voor letter onder het invoerveld).
 */
export function markeer(tekst: string, ctx: Context, opties: Opties, v: Voorstel): Stuk[] {
  const posities = [...tekst.matchAll(/\S+/g)].map(m => ({ van: m.index, tot: m.index + m[0].length, woord: m[0] }));
  const woorden = posities.map(p => p.woord);
  const basis = inTitel(woorden, v.titel);
  const van: (Onderdeel | undefined)[] = woorden.map(() => undefined);
  const terugMet = (extra: Onderdeel[]) => {
    const negeer = new Set([...(opties.negeer ?? []), ...extra]);
    return inTitel(woorden, begrijp(tekst, ctx, { ...opties, soort: v.soort, negeer }).titel);
  };
  for (const o of v.herkend) terugMet([o]).forEach((t, i) => { if (t && !basis[i] && !van[i]) van[i] = o; });
  // Een woord van twee onderdelen tegelijk ("vrijdag" in "elke vrijdag" is herhaling én dag) komt pas terug als alles
  // teruggezet is. Het hoort bij het opgelichte woord ervoor, of anders erna.
  if (v.herkend.length > 1) {
    const alles = terugMet(v.herkend);
    const open = alles.map((t, i) => t && !basis[i] && !van[i]);
    for (let i = 0; i < woorden.length; i++) if (open[i] && i > 0 && van[i - 1]) van[i] = van[i - 1];
    for (let i = woorden.length - 1; i >= 0; i--) if (open[i] && !van[i] && i < woorden.length - 1 && van[i + 1]) van[i] = van[i + 1];
  }
  // Aaneengesloten woorden van hetzelfde onderdeel vormen één stuk ("om 15:00"), met de spatie ertussen.
  const stukken: Stuk[] = [];
  let pos = 0;
  const voeg = (s: string, onderdeel?: Onderdeel) => {
    if (!s) return;
    const vorige = stukken[stukken.length - 1];
    if (vorige && vorige.onderdeel === onderdeel) vorige.tekst += s;
    else stukken.push(onderdeel ? { tekst: s, onderdeel } : { tekst: s });
  };
  posities.forEach((p, i) => {
    const tussen = tekst.slice(pos, p.van);
    voeg(tussen, i > 0 && van[i] && van[i] === van[i - 1] ? van[i] : undefined);
    voeg(p.woord, van[i]);
    pos = p.tot;
  });
  voeg(tekst.slice(pos));
  return stukken;
}
