// Welke wijzigingen zijn nu onderweg naar de server? Eén telling op de plek waar elk verzoek langskomt, zodat afvinken,
// wijzigen, verwijderen, voorkeuren en uploaden allemaal meetellen. Nodig om niet te herladen terwijl er iets loopt
// (components/NieuweVersie.tsx): dan zou het verzoek worden afgebroken.

/** Functies die alleen lezen maar toch als POST gaan. Wat hier niet staat, telt als wijziging (de veilige kant). */
const LEEST = new Set(['household_channel', 'mijn_toegang', 'my_memberships', 'my_invites', 'mag_huishouden_maken',
  'meldingen_beschikbaar', 'my_push_devices', 'uitnodigingsmails']);

let aantal = 0;
export const wijzigingOnderweg = (): boolean => aantal > 0;

function wijzigt(invoer: RequestInfo | URL, opties?: RequestInit): boolean {
  const verzoek = typeof invoer === 'object' && 'method' in invoer ? invoer : null;
  const methode = (opties?.method ?? verzoek?.method ?? 'GET').toUpperCase();
  if (methode === 'GET' || methode === 'HEAD') return false;
  const rpc = String(verzoek?.url ?? invoer).match(/\/rpc\/(\w+)/)?.[1];
  return !rpc || !LEEST.has(rpc);
}

/** fetch voor de Supabase-client: hetzelfde verzoek en antwoord, alleen geteld. */
export const getelderFetch: typeof fetch = async (invoer, opties) => {
  if (!wijzigt(invoer, opties)) return fetch(invoer, opties);
  aantal++;
  try { return await fetch(invoer, opties); } finally { aantal--; }
};

const STAP_MS = 50;
/**
 * Wacht tot er niets meer onderweg is, hoogstens `maxMs`. Eerst één stap: na een tik start het verzoek een fractie later.
 * Geeft false als er dan nog iets loopt.
 */
export async function wachtTotOpgeslagen(maxMs: number, bezig: () => boolean = wijzigingOnderweg): Promise<boolean> {
  for (let t = 0; ; t += STAP_MS) {
    await new Promise(r => setTimeout(r, STAP_MS));
    if (!bezig()) return true;
    if (t >= maxMs) return false;
  }
}
