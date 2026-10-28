// Thuisplanner-website: de ene lanceringsmail versturen en daarna alle adressen wissen. NOG NIET GEBRUIKT.
// Wordt pas gedraaid op de lanceringsdag, na akkoord van de eigenaar, met lanceringsmail-versturen.mjs.
//
// Volgorde (zie docs/thuisplanner-website.md, sectie 7):
//   1. de aanmelding uitzetten (LANCERINGSMELDING_AAN weg); dit script weigert zolang de aanmelding nog openstaat;
//   2. een proefronde (standaard): telt, toont de mail, verstuurt niets en wijzigt niets;
//   3. met --verstuur: één mail per bevestigd adres; direct na elke geslaagde mail wordt dat adres gewist. Wat mislukt,
//      blijft staan en kan opnieuw (zelfde Idempotency-Key, dus geen dubbele mail). Onbevestigde adressen krijgen niets
//      en worden gewist.
// Geen open- of kliktracking in de mail; geen afbeeldingen.
import { verstuur, nieuwToken } from './lanceringsmelding.mjs';

const BASIS = /^https:\/\/(mijnthuisplanner\.nl|([a-z0-9-]+\.)?thuisplanner-website\.pages\.dev)$/;
const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** De lanceringsmail. Definitieve tekst ter beoordeling door de eigenaar (docs/thuisplanner-website.md, sectie 7). */
export function lanceringsmail({ basisUrl, afmeldUrl, contact = '' }) {
  const onderwerp = 'Thuisplanner is live';
  const site = basisUrl.replace(/^https:\/\//, '');
  const tekst = [
    'Hallo,',
    '',
    'Je hebt je aangemeld voor de lanceringsmelding van Thuisplanner. Dit is die ene e-mail: Thuisplanner is nu voor iedereen open.',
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
    + `<p>Je hebt je aangemeld voor de lanceringsmelding van Thuisplanner. Dit is die ene e-mail: <strong>Thuisplanner is nu voor iedereen open.</strong></p>`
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

/**
 * Verstuurt de lanceringsmail aan elk bevestigd adres en wist daarna alles.
 * @param {object} o
 * @param {object} o.db        D1 (of iets met dezelfde prepare/bind/all/run)
 * @param {object} o.env       { LETTERMINT_TOKEN, MAIL_AFZENDER, BASIS_URL }
 * @param {boolean} o.proef    standaard true: niets versturen, niets wijzigen
 */
export async function verstuurLanceringsmail({ db, env, fetcher = fetch, proef = true, contact = '', maxFoutenOpRij = 3, pauzeMs = 0, log = () => {} }) {
  if (!BASIS.test(env?.BASIS_URL ?? '')) throw new Error('BASIS_URL ontbreekt of is niet de eigen site');
  const tel = async status => (await db.prepare('SELECT count(*) AS n FROM aanmelding WHERE status = ?').bind(status).first())?.n ?? 0;
  const uitkomst = { proef, bevestigd: await tel('bevestigd'), onbevestigd: await tel('onbevestigd'), verstuurd: 0, mislukt: [], gewistOnbevestigd: 0, afgebroken: false };
  uitkomst.voorbeeld = lanceringsmail({ basisUrl: env.BASIS_URL, afmeldUrl: `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=…`, contact });
  if (proef) return uitkomst;

  if (!env.LETTERMINT_TOKEN) throw new Error('LETTERMINT_TOKEN ontbreekt');
  if (!/<[^@\s]+@mail\.mijnthuisplanner\.nl>$/.test(env.MAIL_AFZENDER ?? '')) throw new Error('MAIL_AFZENDER moet op mail.mijnthuisplanner.nl eindigen');
  if (!(await aanmeldingStaatUit(env.BASIS_URL, fetcher))) throw new Error('De aanmelding staat nog open. Zet eerst LANCERINGSMELDING_AAN uit (en de site op "uit").');

  const { results } = await db.prepare("SELECT id, email FROM aanmelding WHERE status = 'bevestigd' ORDER BY id").all();
  let foutenOpRij = 0;
  for (const rij of results) {
    // Een afmeldlink voor het mailprogramma (List-Unsubscribe). Het adres wordt direct na het versturen gewist, dus de link
    // hoeft niets meer te doen: het afmeldpad geeft altijd "afgemeld". Het token wordt daarom niet opgeslagen.
    const afmeldUrl = `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=${nieuwToken()}`;
    try {
      await verstuur(env, fetcher, { aan: rij.email, mail: lanceringsmail({ basisUrl: env.BASIS_URL, afmeldUrl, contact }), afmeldUrl, sleutel: `lancering-${rij.id}` });
    } catch (e) {
      uitkomst.mislukt.push(rij.id);
      log(`niet verstuurd (aanmelding ${rij.id}): ${e.message}`);
      if (++foutenOpRij >= maxFoutenOpRij) { uitkomst.afgebroken = true; log(`${maxFoutenOpRij} keer achter elkaar mislukt: gestopt`); break; }
      continue;
    }
    foutenOpRij = 0;
    await db.prepare('DELETE FROM aanmelding WHERE id = ?').bind(rij.id).run();
    uitkomst.verstuurd++;
    if (pauzeMs) await wacht(pauzeMs);
  }
  // Onbevestigde adressen krijgen niets; die gaan nu weg.
  const w = await db.prepare("DELETE FROM aanmelding WHERE status = 'onbevestigd'").run();
  uitkomst.gewistOnbevestigd = w.meta?.changes ?? 0;
  return uitkomst;
}
