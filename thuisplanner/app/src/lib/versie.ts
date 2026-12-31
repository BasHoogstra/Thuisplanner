// Bijwerken zonder nieuw beginschermicoon. Een app op het beginscherm van een iPhone wordt bij het openen meestal niet
// opnieuw geladen: iOS zet het scherm terug zoals het was, dagenlang, met de code van toen. De app moet dus zelf merken dat
// er een nieuwe versie op de server staat.
//
// Welke versie is dat? De bestandsnamen in index.html (assets/index-<hash>.js en .css): die veranderen bij elke build met
// andere inhoud, ook als alleen een VITE_-schakelaar wijzigt, en ook bij terugdraaien. Er is dus geen versienummer nodig.
// Een antwoord zonder die namen (de inlogpagina van Cloudflare Access, een storing) telt nooit als een nieuwe versie.

/** Zo lang moet de app weg zijn geweest voordat hij bij terugkeren zelf herlaadt; korter blijft je scherm staan. */
export const WEG_MS = 60_000;
/** Zo vaak kijkt een app die open blijft staan (tablet, laptop). */
export const KIJK_MS = 15 * 60_000;
/** Hoogstens één keer per zoveel tijd vanzelf herladen: nooit een lus, ook niet als servers even verschillen. */
export const PAUZE_MS = 10 * 60_000;

const SLEUTEL = 'thuisplanner-bijgewerkt';

/** De bestanden van een build uit de HTML, of null als dit niet onze pagina is. */
export function versieUitHtml(html: string): string | null {
  const js = html.match(/<script\b[^>]*\bsrc="[^"]*assets\/([\w.-]+\.js)"/)?.[1];
  if (!js) return null;
  const css = [...html.matchAll(/<link\b[^>]*\bhref="[^"]*assets\/([\w.-]+\.css)"/g)].map(m => m[1]);
  return [js, ...css].join(' ');
}

/** De versie die nu draait, uit de geladen pagina zelf. */
export function eigenVersie(doc: Document = document): string | null {
  return versieUitHtml([...doc.querySelectorAll('script[src], link[rel="stylesheet"][href]')]
    .map(e => (e.cloneNode() as Element).outerHTML).join(''));
}

/** De versie op de server, of null als dat nu niet te zeggen is (geen verbinding, inlogpagina, storing). */
export async function versieOpServer(haal: typeof fetch = fetch): Promise<string | null> {
  try {
    const r = await haal(window.location.pathname, { cache: 'no-store', credentials: 'same-origin' });
    return r.ok ? versieUitHtml(await r.text()) : null;
  } catch {
    return null;
  }
}

/** Mag de app nu vanzelf herladen? Zonder opslag weten we niet of het net al gebeurde: dan nooit. */
// sessionStorage staat bewust binnen de try: een browser die opslag blokkeert, geeft al bij het opvragen een fout.
export function magVanzelf(nu: number): boolean {
  try { return nu - Number(sessionStorage.getItem(SLEUTEL) ?? 0) >= PAUZE_MS; } catch { return false; }
}
/** Onthoudt het moment. Geeft false als dat niet lukt; herlaad dan niet vanzelf. */
export function onthoudHerladen(nu: number): boolean {
  try { sessionStorage.setItem(SLEUTEL, String(nu)); return true; } catch { return false; }
}

const TEKSTVELDEN = 'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="number"], input[type="url"], input[type="tel"], input[type="password"]';
/**
 * Is er op de pagina iets wat bij herladen weg zou zijn: een open venster, getypte tekst, invoer die niet is opgeslagen,
 * een opslag die loopt, of "Ongedaan maken"?
 */
export function ietsBezig(doc: Document = document): boolean {
  if (doc.querySelector('[role="dialog"], [aria-busy="true"], .niet-opgeslagen, .melding')) return true;
  return [...doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(TEKSTVELDEN)].some(v => v.value.trim() !== '');
}
