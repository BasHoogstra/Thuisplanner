// Thuisplanner-website: de ene lanceringsmail versturen en daarna alle adressen wissen. NOG NIET GEBRUIKT.
// Wordt pas gedraaid op de lanceringsdag, na akkoord van de eigenaar, met lanceringsmail-versturen.mjs.
//
// Volgorde (zie docs/thuisplanner-website.md, sectie 7):
//   1. de aanmelding uitzetten (LANCERINGSMELDING_AAN weg); dit script weigert zolang de aanmelding nog openstaat;
//   2. een proefronde (standaard): telt, toont de mail, verstuurt niets en wijzigt niets;
//   3. met --verstuur: één mail per bevestigd adres; direct na elke geslaagde mail wordt dat adres gewist. Zeker geweigerd:
//      blijft staan, de volgende ronde probeert met een nieuwe sleutel. Onzeker: blijft staan, en wordt alleen binnen 23 uur
//      na de eerste poging herhaald (zelfde Idempotency-Key en inhoud, dus geen dubbele mail); daarna nooit meer
//      automatisch, maar op de controlelijst (lanceringsmelding-beheer.mjs lancering-controle). Onbevestigde adressen
//      krijgen niets en worden gewist.
// Geen open- of kliktracking in de mail; geen afbeeldingen.
import { controleerJournaal } from './journaal.mjs';
import { hash, herstelpunt, mailVerzoek, verstuur } from './lanceringsmelding.mjs';

const BASIS = /^https:\/\/(mijnthuisplanner\.nl|([a-z0-9-]+\.)?thuisplanner-website\.pages\.dev)$/;
const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** De lanceringsmail. Definitieve tekst ter beoordeling door de eigenaar (docs/thuisplanner-website.md, sectie 7). */
export function lanceringsmail({ basisUrl, afmeldUrl, contact = '' }) {
  const onderwerp = 'Thuisplanner is live';
  const site = basisUrl.replace(/^https:\/\//, '');
  const tekst = [
    'Hallo,',
    '',
    'Je hebt je aangemeld voor de lanceringsmelding van Thuisplanner. Dit is die ene e-mail: Thuisplanner is nu voor iedereen beschikbaar.',
    '',
    `Op ${site} lees je hoe je begint:`,
    basisUrl,
    '',
    'Dit was de enige e-mail die je van ons krijgt over de lancering. We hebben je adres na het versturen van deze mail verwijderd; je hoeft niets te doen.',
    ...(contact ? ['', `Vragen? Mail ons op ${contact}.`] : []),
    '',
    'Thuisplanner',
    'Minder onthouden. Meer geregeld.',
  ].join('\n');
  const html = `<!doctype html><html lang="nl"><body style="font-family:system-ui,sans-serif;color:#243532;line-height:1.5">`
    + `<p>Hallo,</p>`
    + `<p>Je hebt je aangemeld voor de lanceringsmelding van Thuisplanner. Dit is die ene e-mail: <strong>Thuisplanner is nu voor iedereen beschikbaar.</strong></p>`
    + `<p><a href="${escape(basisUrl)}" style="display:inline-block;background:#176b63;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">Lees hoe je begint</a></p>`
    + `<p>Dit was de enige e-mail die je van ons krijgt over de lancering. We hebben je adres na het versturen van deze mail verwijderd; je hoeft niets te doen.</p>`
    + (contact ? `<p>Vragen? Mail ons op <a href="mailto:${escape(contact)}" style="color:#176b63">${escape(contact)}</a>.</p>` : '')
    + `<p>Thuisplanner<br><span style="color:#57645f">Minder onthouden. Meer geregeld.</span></p>`
    + `<p style="font-size:13px;color:#57645f"><a href="${escape(afmeldUrl)}" style="color:#57645f">Afmelden</a> (je adres is al verwijderd)</p></body></html>`;
  return { onderwerp, tekst, html };
}

/** Staat de aanmelding uit? De functies antwoorden dan met 503 (achterkant/lanceringsmelding.mjs, actief()). */
export async function aanmeldingStaatUit(basisUrl, fetcher = fetch) {
  try {
    const r = await fetcher(`${basisUrl}/api/lanceringsmelding/bevestig?t=controle`, { method: 'GET', redirect: 'manual' });
    return r.status === 503;
  } catch {
    return false;
  }
}

const wacht = ms => new Promise(ok => setTimeout(ok, ms));

/** Een vaste afmeldlink per aanmelding (List-Unsubscribe). Het adres wordt direct na het versturen gewist, dus de link
 *  hoeft niets meer te doen: het afmeldpad geeft altijd "afgemeld". Vast (afgeleid van de id) zodat een nieuwe poging
 *  precies dezelfde inhoud heeft; dan herkent Lettermint de Idempotency-Key en verstuurt het geen tweede mail. */
async function vasteAfmeldToken(id) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`thuisplanner-lancering-afmelden-${id}`)));
  return btoa(String.fromCharCode(...d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Een onzekere poging mag alleen binnen dit venster (vanaf de eerste poging van de ronde) worden herhaald, met dezelfde
 *  sleutel en inhoud. Lettermint onthoudt een Idempotency-Key 24 uur na het eerste gebruik; ons tijdstip ligt vóór dat
 *  eerste gebruik (het wordt vastgelegd vóór het verzoek), en het uur marge dekt klokverschil en de duur van het verzoek. */
export const HERHAAL_VENSTER_UUR = 23;
/** Een poging die langer 'bezig' staat, is van een gestopt proces en telt als onzeker. Ruim boven 2 × VERZOEK_TIMEOUT_MS. */
export const CLAIM_GELDIG_MINUTEN = 15;
/** Hoe lang één verzoek aan Lettermint mag duren; daarna onzeker. */
export const VERZOEK_TIMEOUT_MS = 30_000;

/**
 * Claimt een aanmelding vóór het versturen, in één SQL-opdracht per stap (vergelijk en wijzig), zodat twee rondes tegelijk
 * nooit dezelfde aanmelding versturen. Geeft { herhaling } als dit proces mag versturen, { controle } als de aanmelding
 * handmatig moet worden gecontroleerd, { bezig } als een ander proces haar net heeft geclaimd, of { weg } als de aanmelding
 * intussen niet meer in aanmerking komt (al verstuurd en gewist door een andere ronde, afgemeld, of geblokkeerd). Elke
 * stap die een claim geeft, controleert dat in dezelfde SQL-opdracht: de lijst van het begin van de ronde kan verouderd zijn.
 */
async function claim(db, id, inhoudHash, nu, punt) {
  const iso = nu.toISOString();
  const venster = new Date(nu.getTime() - HERHAAL_VENSTER_UUR * 3600_000).toISOString();
  const verlopen = new Date(nu.getTime() - CLAIM_GELDIG_MINUTEN * 60_000).toISOString();
  const gelukt = async (sql, ...p) => (await db.prepare(sql).bind(...p).run()).meta?.changes === 1;
  const komtInAanmerking = "EXISTS (SELECT 1 FROM aanmelding WHERE id = ? AND status = 'bevestigd' AND bevestigd_op > ?)";
  // 1. Nog nooit geprobeerd: ronde 0.
  if (await gelukt(`INSERT INTO lanceringspoging (aanmelding_id, ronde, inhoud_hash, eerste_poging_op, laatste_poging_op, pogingen, status) SELECT ?, 0, ?, ?, ?, 1, 'bezig' WHERE ${komtInAanmerking} ON CONFLICT(aanmelding_id) DO NOTHING`, id, inhoudHash, iso, iso, id, punt)) return { herhaling: false, iso };
  // 2. Zeker geweigerd (nooit aangenomen): een nieuwe ronde met een nieuwe sleutel en een nieuw venster.
  if (await gelukt(`UPDATE lanceringspoging SET ronde = ronde + 1, inhoud_hash = ?, eerste_poging_op = ?, laatste_poging_op = ?, pogingen = pogingen + 1, status = 'bezig' WHERE aanmelding_id = ? AND status = 'geweigerd' AND ${komtInAanmerking}`, inhoudHash, iso, iso, id, id, punt)) return { herhaling: false, iso };
  // 3. Onzeker, of 'bezig' van een gestopt proces: alleen binnen het venster en met precies dezelfde inhoud.
  const onzeker = "(status = 'onzeker' OR (status = 'bezig' AND laatste_poging_op < ?))";
  if (await gelukt(`UPDATE lanceringspoging SET laatste_poging_op = ?, pogingen = pogingen + 1, status = 'bezig' WHERE aanmelding_id = ? AND ${onzeker} AND inhoud_hash = ? AND eerste_poging_op > ? AND ${komtInAanmerking}`, iso, id, verlopen, inhoudHash, venster, id, punt)) return { herhaling: true, iso };
  // 4. Onzeker, maar buiten het venster of met andere inhoud: nooit meer automatisch; handmatig controleren.
  if (await gelukt(`UPDATE lanceringspoging SET status = 'controle' WHERE aanmelding_id = ? AND ${onzeker}`, id, verlopen)) return { controle: true };
  const rij = await db.prepare('SELECT status FROM lanceringspoging WHERE aanmelding_id = ?').bind(id).first();
  if (!rij) return { weg: true };
  return rij.status === 'controle' ? { controle: true } : { bezig: true };
}

/**
 * Verstuurt de lanceringsmail aan elk bevestigd adres en wist daarna alles.
 *
 * Per adres, in deze volgorde (veilig bij uitval op elk moment):
 *   1. claimen in lanceringspoging (zie claim): vastgelegd vóór het verzoek, met de hash van de inhoud;
 *   2. een volgnummer in lanceringslog én in het journaal buiten de database (op schijf vóór het verzoek);
 *   3. het verzoek aan Lettermint met sleutel lancering-<id>-<ronde>;
 *   4. verzonden: eerst de aanmelding wissen, dan de status (valt het proces hiertussen uit, dan blijft alleen een status
 *      zonder adres over, nooit een adres zonder status); anders de status 'onzeker' of 'geweigerd'.
 * @param {object} o
 * @param {object} o.db        D1 (of iets met dezelfde prepare/bind/all/run)
 * @param {object} o.env       { LETTERMINT_TOKEN, MAIL_AFZENDER, BASIS_URL }
 * @param {boolean} o.proef    standaard true: niets versturen, niets wijzigen
 * @param {object} o.journaal  verplicht bij versturen (achterkant/journaal.mjs)
 */
export async function verstuurLanceringsmail({ db, env, fetcher = fetch, proef = true, contact = '', maxFoutenOpRij = 3, pauzeMs = 0, log = () => {}, journaal, klok = () => new Date() }) {
  if (!BASIS.test(env?.BASIS_URL ?? '')) throw new Error('BASIS_URL ontbreekt of is niet de eigen site');
  const punt = await herstelpunt(db);
  const n = async (sql, ...p) => (await db.prepare(sql).bind(...p).first())?.n ?? 0;
  const uitkomst = {
    proef,
    bevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op > ?", punt),
    geblokkeerd: punt ? await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op <= ?", punt) : 0,
    onbevestigd: await n("SELECT count(*) AS n FROM aanmelding WHERE status = 'onbevestigd'"),
    verstuurd: 0, mislukt: [], onzeker: [], controle: [], bezig: [], gewistOnbevestigd: 0, gewistGeblokkeerd: 0, afgebroken: false,
  };
  uitkomst.voorbeeld = lanceringsmail({ basisUrl: env.BASIS_URL, afmeldUrl: `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=…`, contact });
  if (proef) return uitkomst;

  if (!env.LETTERMINT_TOKEN) throw new Error('LETTERMINT_TOKEN ontbreekt');
  if (!/<[^@\s]+@mail\.mijnthuisplanner\.nl>$/.test(env.MAIL_AFZENDER ?? '')) throw new Error('MAIL_AFZENDER moet op mail.mijnthuisplanner.nl eindigen');
  if (!(await aanmeldingStaatUit(env.BASIS_URL, fetcher))) throw new Error('De aanmelding staat nog open. Zet eerst LANCERINGSMELDING_AAN uit (en de site op "uit").');

  // Is de database teruggezet (journaal buiten de database)? Dan eerst het herstelpunt opnieuw vastleggen.
  await controleerJournaal(db, journaal);

  // Alleen bevestigd en niet geblokkeerd na een herstel van de database.
  const { results } = await db.prepare("SELECT id, email FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op > ? ORDER BY id").bind(punt).all();
  let foutenOpRij = 0;
  for (const rij of results) {
    const afmeldUrl = `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=${await vasteAfmeldToken(rij.id)}`;
    const mail = lanceringsmail({ basisUrl: env.BASIS_URL, afmeldUrl, contact });
    const c = await claim(db, rij.id, await hash(mailVerzoek(env, { aan: rij.email, mail, afmeldUrl })), klok(), punt);
    if (c.weg) continue;
    if (c.controle) { uitkomst.controle.push(rij.id); log(`handmatig controleren, niet automatisch opnieuw (aanmelding ${rij.id})`); continue; }
    if (c.bezig) { uitkomst.bezig.push(rij.id); log(`wordt al door een ander proces verstuurd (aanmelding ${rij.id})`); continue; }
    const { ronde } = await db.prepare('SELECT ronde FROM lanceringspoging WHERE aanmelding_id = ?').bind(rij.id).first();
    // Eerst het volgnummer in de database en in het journaal (op schijf), dan pas het verzoek.
    const volgnummer = (await db.prepare('INSERT INTO lanceringslog (op) VALUES (?)').bind(c.iso).run()).meta?.last_row_id;
    // Zonder bruikbaar volgnummer is een teruggezette database later niet te herkennen: dan niet versturen. De claim blijft
    // 'bezig' en telt na de claimtijd als onzeker (dus alleen binnen het venster opnieuw).
    if (!Number.isInteger(volgnummer) || volgnummer < 1) throw new Error('De database gaf geen volgnummer terug; er is niets verstuurd');
    await journaal.schrijf({ soort: 'poging', log: volgnummer, op: c.iso });
    const resultaat = await verstuur(env, fetcher, { aan: rij.email, mail, afmeldUrl, sleutel: `lancering-${rij.id}-${ronde}`, eerderOnzeker: c.herhaling, timeoutMs: VERZOEK_TIMEOUT_MS });
    if (resultaat !== 'verzonden') {
      // Geweigerd: zeker niet verstuurd; de volgende ronde gebruikt een nieuwe sleutel. Onzeker: misschien wel; een volgende
      // ronde herhaalt alleen binnen het venster (zelfde sleutel en inhoud, Lettermint geeft dan het eerdere antwoord).
      await db.prepare("UPDATE lanceringspoging SET status = ? WHERE aanmelding_id = ? AND status = 'bezig' AND laatste_poging_op = ?").bind(resultaat, rij.id, c.iso).run();
      (resultaat === 'onzeker' ? uitkomst.onzeker : uitkomst.mislukt).push(rij.id);
      log(`${resultaat === 'onzeker' ? `onzeker, opnieuw proberen kan tot ${HERHAAL_VENSTER_UUR} uur na de eerste poging` : 'geweigerd'} (aanmelding ${rij.id})`);
      if (++foutenOpRij >= maxFoutenOpRij) { uitkomst.afgebroken = true; log(`${maxFoutenOpRij} keer achter elkaar niet verzonden: gestopt`); break; }
      continue;
    }
    foutenOpRij = 0;
    await db.prepare('DELETE FROM aanmelding WHERE id = ?').bind(rij.id).run();
    await db.prepare('DELETE FROM lanceringspoging WHERE aanmelding_id = ?').bind(rij.id).run();
    uitkomst.verstuurd++;
    if (pauzeMs) await wacht(pauzeMs);
  }
  // Onbevestigde en (na een herstel) geblokkeerde adressen krijgen niets; die gaan nu weg.
  const w = await db.prepare("DELETE FROM aanmelding WHERE status = 'onbevestigd'").run();
  uitkomst.gewistOnbevestigd = w.meta?.changes ?? 0;
  if (punt) {
    const g = await db.prepare("DELETE FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op <= ?").bind(punt).run();
    uitkomst.gewistGeblokkeerd = g.meta?.changes ?? 0;
  }
  // Statussen zonder aanmelding (afgemeld, gewist, of uitval tussen de twee wisopdrachten) gaan ook weg.
  await db.prepare('DELETE FROM lanceringspoging WHERE aanmelding_id NOT IN (SELECT id FROM aanmelding)').run();
  return uitkomst;
}
