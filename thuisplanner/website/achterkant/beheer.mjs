// Thuisplanner-website: beheer van de lanceringsmelding (tellen, exporteren, één adres verwijderen, opruimen).
// Alleen voor de eigenaar, vanaf de eigen computer, via lanceringsmelding-beheer.mjs en de D1-API (achterkant/d1-api.mjs).
// Er is geen webadres dat adressen toont of exporteert.
import path from 'node:path';
import { BEVESTIGD_BEWAREN_MAANDEN, normaliseerEmail, ruimOp } from './lanceringsmelding.mjs';

/** Aantallen, zonder adressen. "Mails sinds" is een ondergrens: afgemelde of gewiste aanmeldingen tellen niet mee. */
export async function tel(db, nu = new Date()) {
  const n = async (sql, ...p) => (await db.prepare(sql).bind(...p).first())?.n ?? 0;
  const maandBegin = new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth(), 1)).toISOString();
  const oudste = await db.prepare("SELECT min(bevestigd_op) AS t FROM aanmelding WHERE status = 'bevestigd'").first();
  return {
    bevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'bevestigd'"),
    onbevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'onbevestigd'"),
    mailsDezeMaandMinstens: await n('SELECT count(*) AS n FROM aanmelding WHERE laatste_mail_op >= ?', maandBegin),
    oudsteBevestiging: oudste?.t ?? null,
    bewaartermijnMaanden: BEVESTIGD_BEWAREN_MAANDEN,
  };
}

/** Een CSV-cel, veilig voor spreadsheets: geen formules (=, +, -, @, tab) en aanhalingstekens verdubbeld. */
export function csvCel(waarde) {
  let s = String(waarde ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",;\n\r]/.test(s) || s.startsWith("'") ? `"${s.replace(/"/g, '""')}"` : s;
}

/** De bevestigde aanmeldingen als CSV (alleen wat nodig is: adres, moment van bevestigen, versie van de toestemming). */
export async function exporteer(db) {
  const { results } = await db.prepare("SELECT email, bevestigd_op, toestemming_versie FROM aanmelding WHERE status = 'bevestigd' ORDER BY bevestigd_op, id").all();
  const regels = ['email,bevestigd_op,toestemming_versie', ...results.map(r => [r.email, r.bevestigd_op, r.toestemming_versie].map(csvCel).join(','))];
  return { aantal: results.length, csv: regels.join('\r\n') + '\r\n' };
}

/** Verwijdert één adres (bevestigd of niet), bijvoorbeeld op verzoek per mail. Geeft het aantal gewiste rijen. */
export async function verwijder(db, email) {
  const e = normaliseerEmail(email);
  if (!e) throw new Error('Dat is geen geldig e-mailadres');
  const r = await db.prepare('DELETE FROM aanmelding WHERE email = ?').bind(e).run();
  return r.meta?.changes ?? 0;
}

/** Ruimt nu op (zoals de nachtelijke Worker): onbevestigd na 7 dagen, bevestigd na 24 maanden. */
export const ruimNuOp = (db, nu = new Date()) => ruimOp(db, nu);

/**
 * Mag de export naar dit pad? Alleen een nieuw .csv-bestand buiten de repository (zodat de adressen niet per ongeluk in
 * git belanden); een bestaand bestand wordt nooit overschreven. Geeft het volledige pad of gooit een fout.
 */
export function veiligExportPad(pad, { repo, bestaat }) {
  if (!pad) throw new Error('Geef een bestand op met --bestand <pad>.csv');
  const vol = path.resolve(pad);
  if (path.extname(vol).toLowerCase() !== '.csv') throw new Error('Het exportbestand moet op .csv eindigen');
  const rel = path.relative(path.resolve(repo), vol);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('Niet exporteren binnen de repository: de adressen mogen niet in git belanden');
  if (bestaat(vol)) throw new Error('Dat bestand bestaat al; kies een nieuwe naam (er wordt niets overschreven)');
  return vol;
}
