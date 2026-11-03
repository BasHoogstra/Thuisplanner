// Thuisplanner-website: beheer van de lanceringsmelding (tellen, exporteren, één adres verwijderen, opruimen).
// Alleen voor de eigenaar, vanaf de eigen computer, via lanceringsmelding-beheer.mjs en de D1-API (achterkant/d1-api.mjs).
// Er is geen webadres dat adressen toont of exporteert.
import path from 'node:path';
import { hoogsteVolgnummer, journaalStand } from './journaal.mjs';
import { BEVESTIGD_BEWAREN_MAANDEN, herstelpunt, normaliseerEmail, ruimOp } from './lanceringsmelding.mjs';

/** Aantallen, zonder adressen. De mails komen uit de teltabel van de daglimiet (alle bevestigingsmails, ook
 *  herverzendingen en mails van later gewiste aanmeldingen); de lanceringsmail zelf telt daar niet in mee. */
export async function tel(db, nu = new Date()) {
  const n = async (sql, ...p) => (await db.prepare(sql).bind(...p).first())?.n ?? 0;
  const maandBegin = new Date(Date.UTC(nu.getUTCFullYear(), nu.getUTCMonth(), 1)).toISOString();
  const oudste = await db.prepare("SELECT min(bevestigd_op) AS t FROM aanmelding WHERE status = 'bevestigd'").first();
  const punt = await herstelpunt(db);
  return {
    bevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op > ?", punt),
    geblokkeerd: punt ? await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op <= ?", punt) : 0,
    herstelpunt: punt || null,
    onbevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'onbevestigd'"),
    mailsDezeMaand: await n('SELECT count(*) AS n FROM verzending WHERE op >= ?', maandBegin),
    mailsLaatste24uur: await n('SELECT count(*) AS n FROM verzending WHERE op > ?', new Date(nu.getTime() - 24 * 3600_000).toISOString()),
    oudsteBevestiging: oudste?.t ?? null,
    lanceringOnzeker: await n("SELECT count(*) AS n FROM lanceringspoging WHERE status IN ('bezig', 'onzeker')"),
    lanceringControle: await n("SELECT count(*) AS n FROM lanceringspoging WHERE status = 'controle'"),
    bewaartermijnMaanden: BEVESTIGD_BEWAREN_MAANDEN,
  };
}

/** Een CSV-cel, veilig voor spreadsheets: geen formules (=, +, -, @, tab) en aanhalingstekens verdubbeld. */
export function csvCel(waarde) {
  let s = String(waarde ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",;\n\r]/.test(s) || s.startsWith("'") ? `"${s.replace(/"/g, '""')}"` : s;
}

/** De bevestigde aanmeldingen als CSV (alleen wat nodig is: adres, moment van bevestigen, versie van de toestemming).
 *  Geblokkeerde aanmeldingen (na een herstel van de database) staan er niet in. */
export async function exporteer(db) {
  const { results } = await db.prepare("SELECT email, bevestigd_op, toestemming_versie FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op > ? ORDER BY bevestigd_op, id").bind(await herstelpunt(db)).all();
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

/**
 * Legt na een herstel van de database (D1 Time Travel) het herstelpunt vast. Bevestigingen op of vóór dat punt zijn daarna
 * geblokkeerd voor verzending. Het punt kan alleen later worden gezet, nooit eerder of weg: een akkoord van de beheerder
 * herstelt geen ingetrokken toestemming van bezoekers. Geeft het vastgelegde herstelpunt terug.
 *
 * Met een journaal (het beheerscript geeft dat altijd mee) gelden ook de grenzen van buiten de database: het punt moet
 * op of na het laatste herstelpunt én het laatste tijdstip in het journaal liggen. Wat al een lanceringsmail kreeg, was
 * vóór die poging bevestigd en blijft dus geblokkeerd, ook als het herstel die aanmelding heeft teruggezet. Daarna krijgt
 * de database een volgnummer boven dat van het journaal, en komt het punt in het journaal.
 */
export async function legHerstelpuntVast(db, punt, nu = new Date(), { journaal } = {}) {
  if (typeof punt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(punt) || Number.isNaN(Date.parse(punt))) {
    throw new Error('Het herstelpunt moet een tijdstip in UTC zijn, bijvoorbeeld 2026-11-02T10:00:00.000Z');
  }
  const iso = new Date(punt).toISOString();
  if (iso > nu.toISOString()) throw new Error('Het herstelpunt kan niet in de toekomst liggen');
  const j = journaal ? journaalStand(await journaal.lees()) : null;
  const ondergrens = j ? [j.herstelpunt, j.laatsteOp].sort().at(-1) : '';
  if (iso < ondergrens) throw new Error(`Het herstelpunt moet op of na ${ondergrens} liggen (het laatste moment in het journaal, buiten de database)`);
  await db.prepare('INSERT INTO herstel (id, herstelpunt, vastgelegd_op) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET herstelpunt = excluded.herstelpunt, vastgelegd_op = excluded.vastgelegd_op WHERE excluded.herstelpunt >= herstel.herstelpunt')
    .bind(iso, nu.toISOString()).run();
  const nuVast = await herstelpunt(db);
  if (nuVast !== iso) throw new Error(`Er staat al een later herstelpunt (${nuVast}); een eerder punt zou geblokkeerde aanmeldingen vrijgeven en wordt geweigerd`);
  if (journaal) {
    const log = Math.max(await hoogsteVolgnummer(db), j.log) + 1;
    await db.prepare('INSERT INTO lanceringslog (id, op) VALUES (?, ?)').bind(log, nu.toISOString()).run();
    await journaal.schrijf({ soort: 'herstel', herstelpunt: nuVast, log, op: nu.toISOString() });
  }
  return nuVast;
}

/** De aanmeldingen waarvan de lanceringsmail handmatig moet worden gecontroleerd (onzeker en buiten het veilige venster,
 *  of met een andere inhoud dan de eerste poging). Zonder adressen: de sleutel en het tijdstip zoek je op in het
 *  verzendlogboek van Lettermint (28 dagen bewaard). */
export async function lanceringControle(db) {
  const { results } = await db.prepare("SELECT aanmelding_id AS id, 'lancering-' || aanmelding_id || '-' || ronde AS sleutel, eerste_poging_op, laatste_poging_op, pogingen FROM lanceringspoging WHERE status = 'controle' ORDER BY aanmelding_id").all();
  return results;
}

/**
 * Handelt één controle af, na het nakijken van het verzendlogboek van Lettermint:
 *   'bezorgd'      de mail is aangekomen (of het is niet meer na te gaan): het adres wordt gewist, geen tweede mail;
 *   'niet-bezorgd' Lettermint heeft deze sleutel aantoonbaar nooit aangenomen: de volgende ronde verstuurt met een nieuwe
 *                  sleutel. Bij twijfel altijd 'bezorgd': liever één mail te weinig dan een tweede.
 */
export async function handelControleAf(db, id, oordeel) {
  if (!Number.isInteger(id) || id < 1) throw new Error('Geef de id van de aanmelding (uit lancering-controle)');
  const rij = await db.prepare('SELECT status FROM lanceringspoging WHERE aanmelding_id = ?').bind(id).first();
  if (rij?.status !== 'controle') throw new Error('Deze aanmelding staat niet op de controlelijst');
  if (oordeel === 'bezorgd') {
    await db.prepare('DELETE FROM aanmelding WHERE id = ?').bind(id).run();
    await db.prepare("DELETE FROM lanceringspoging WHERE aanmelding_id = ? AND status = 'controle'").bind(id).run();
  } else if (oordeel === 'niet-bezorgd') {
    await db.prepare("UPDATE lanceringspoging SET status = 'geweigerd' WHERE aanmelding_id = ? AND status = 'controle'").bind(id).run();
  } else {
    throw new Error('Kies bezorgd of niet-bezorgd');
  }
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
