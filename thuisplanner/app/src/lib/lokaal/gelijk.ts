// "Gelijk aan je invoer = gelukt" (vervolg op #140): valt het antwoord weg terwijl de server je wijziging wél opsloeg, dan
// botst een tweede poging met je eigen eerste. Staat op de server precies wat je probeerde op te slaan, dan is het gelukt.

/** Een waarde zoals de server haar bewaart: leeg is null, tijden zonder seconden, personen zonder volgorde. */
function norm(v: unknown): unknown {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return null;
    return /^\d\d:\d\d:00$/.test(s) ? s.slice(0, 5) : s;
  }
  if (Array.isArray(v)) return v.length ? JSON.stringify(v.map(norm).sort()) : null;
  return v;
}

/**
 * Staan alle velden die je probeerde op te slaan zo op de server? Een veld dat de rij niet heeft, telt als afwijkend: dan
 * weten we het niet zeker, en blijft het een conflict.
 */
export function zelfdeVelden(velden: Record<string, unknown>, rij: Record<string, unknown>): boolean {
  return Object.entries(velden).every(([k, v]) => k in rij && norm(v) === norm(rij[k]));
}
