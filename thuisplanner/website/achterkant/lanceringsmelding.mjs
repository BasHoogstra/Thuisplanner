// Thuisplanner-website: de achterkant van de lanceringsmelding (Cloudflare Pages Function met D1). NOG NIET ACTIEF.
// Deze code draait pas als de eigenaar akkoord geeft en de beheerder D1, Turnstile en Lettermint aansluit
// (docs/thuisplanner-website.md, sectie 7). Zonder LANCERINGSMELDING_AAN=ja en alle instellingen antwoordt elk pad met
// 503 en gebeurt er niets.
//
// Stroom (dubbele bevestiging):
//   POST /api/lanceringsmelding            e-mail + toestemming + Turnstile → rij 'onbevestigd' + bevestigingsmail
//   GET  /api/lanceringsmelding/bevestig   pagina met een knop (een mailscanner die de link opent, bevestigt niets)
//   POST /api/lanceringsmelding/bevestig   token → 'bevestigd'
//   GET  /api/lanceringsmelding/afmelden   pagina met een knop
//   POST /api/lanceringsmelding/afmelden   token → rij verwijderd (ook "one-click" uit de mail, RFC 8058)
//
// Geen opsomming van adressen: wie zich aanmeldt, ziet altijd dezelfde uitkomst, of het adres nu nieuw, onbevestigd of
// al bevestigd is. Geen IP-adres of browsergegevens in de database of in de aanvraag aan Turnstile.
// Zonder afhankelijkheden; getest met node --test en een echte SQLite (node:sqlite) in plaats van D1.

const TURNSTILE_CONTROLE = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const LETTERMINT_API = 'https://api.lettermint.co/v1/send';
export const BEVESTIG_GELDIG_UUR = 48;
export const ONBEVESTIGD_WISSEN_DAGEN = 7;
/** Bewaartermijn van een bevestigde aanmelding: uiterlijk 24 maanden na de bevestiging (besluit eigenaar, 28 okt 2026). */
export const BEVESTIGD_BEWAREN_MAANDEN = 24;
/** Standaard maximaal zoveel bevestigingsmails per 24 uur. Website en app delen het Lettermint-tegoed (gratis: 300 per
 *  maand); een aanval op het formulier mag de inlogcodes van de app niet opmaken. Instelbaar met MAILS_PER_DAG_MAX. */
export const MAILS_PER_DAG_STANDAARD = 10;
export const OPNIEUW_MAILEN_NA_MINUTEN = 10;
const MAX_BODY = 4096;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const EMAIL = /^[^@\s<>"(),;:\\[\]]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Beveiligingsheaders voor wat de functie zelf terugstuurt (_headers geldt niet voor Functions). */
function kop(extra = {}) {
  return {
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    // De tokens staan in de URL: nooit doorgeven aan een andere site. Niet 'no-referrer': dan stuurt de browser bij de knop
    // (bevestigen, afmelden) 'Origin: null' mee en weigert de herkomstcontrole de eigen site (gevonden met de browsertest).
    'Referrer-Policy': 'same-origin',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    ...extra,
  };
}
const naar = (env, pad) => new Response(null, { status: 303, headers: kop({ Location: `${env.BASIS_URL}${pad}` }) });
const niet = (status, tekst) => new Response(tekst, { status, headers: kop({ 'Content-Type': 'text/plain; charset=utf-8' }) });

/** Staat de melding aan, en is alles ingesteld? Zo niet, dan doet de functie niets. */
export function actief(env) {
  return env?.LANCERINGSMELDING_AAN === 'ja' && !!env.DB && !!env.TURNSTILE_SECRET && !!env.LETTERMINT_TOKEN
    && typeof env.MAIL_AFZENDER === 'string' && /<[^@\s]+@mail\.mijnthuisplanner\.nl>$/.test(env.MAIL_AFZENDER)
    && BASIS.test(env.BASIS_URL ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(env.TOESTEMMING_VERSIE ?? '');
}
// Het echte domein, of (voor de proef vóór de domeinkoppeling) het eigen Pages-project en zijn voorbeeldadressen.
const BASIS = /^https:\/\/(mijnthuisplanner\.nl|([a-z0-9-]+\.)?thuisplanner-website\.pages\.dev)$/;

/** Normaliseert en controleert een e-mailadres; null als het geen bruikbaar adres is. */
export function normaliseerEmail(waarde) {
  if (typeof waarde !== 'string') return null;
  const e = waarde.trim().toLowerCase();
  return e.length >= 6 && e.length <= 254 && EMAIL.test(e) ? e : null;
}

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function nieuwToken() { return base64url(crypto.getRandomValues(new Uint8Array(32))); }
export async function hash(token) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('');
}
const plus = (nu, ms) => new Date(nu.getTime() + ms).toISOString();
const UUR = 3600_000;

async function leesFormulier(request) {
  const lengte = Number(request.headers.get('content-length') ?? '0');
  if (lengte > MAX_BODY) return null;
  const tekst = await request.text();
  if (tekst.length > MAX_BODY) return null;
  const soort = request.headers.get('content-type') ?? '';
  if (!/^application\/x-www-form-urlencoded\b/.test(soort) && !/^multipart\/form-data\b/.test(soort) && tekst) return null;
  if (/^multipart\/form-data\b/.test(soort)) return new Response(tekst, { headers: { 'content-type': soort } }).formData();
  return new URLSearchParams(tekst);
}

/** Komt een POST van onze eigen site? (Een "one-click"-afmelding uit een mailprogramma heeft geen Origin.) */
function eigenHerkomst(request, env, { zonderMag = false } = {}) {
  const o = request.headers.get('origin');
  if (!o) return zonderMag;
  return o === env.BASIS_URL;
}

async function turnstileGeldig(antwoord, env, fetcher) {
  if (typeof antwoord !== 'string' || !antwoord || antwoord.length > 2048) return false;
  try {
    const r = await fetcher(TURNSTILE_CONTROLE, { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: antwoord }) });
    if (!r.ok) return false;
    const b = await r.json();
    return b?.success === true && b.action === 'lanceringsmelding' && b.hostname === new URL(env.BASIS_URL).hostname;
  } catch {
    return false;
  }
}

const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Het contactadres in de mails (gelijk aan gegevens.json → bedrijf.email; de Functions lezen gegevens.json niet). */
export const CONTACT_MAIL = 'contact@mijnthuisplanner.nl';

/** De bevestigingsmail. Geen reclame; alleen wat nodig is om te bevestigen of af te melden, met duidelijk wie hem stuurt
 *  en waarom (dat helpt ook tegen het spamfilter). */
export function bevestigingsmail({ bevestigUrl, afmeldUrl }) {
  const onderwerp = 'Bevestig je aanmelding bij Thuisplanner';
  const waarom = 'Je krijgt deze mail omdat dit e-mailadres op mijnthuisplanner.nl is ingevuld voor de lanceringsmelding van Thuisplanner.';
  const tekst = [
    'Hallo,',
    '',
    waarom,
    `Bevestig je aanmelding met deze link (${BEVESTIG_GELDIG_UUR} uur geldig):`,
    bevestigUrl,
    '',
    'Daarna krijg je precies één e-mail: wanneer Thuisplanner officieel live gaat. Daarna verwijderen we je adres.',
    '',
    `Heb je dit niet zelf ingevuld? Dan kun je deze mail negeren. Zonder bevestiging sturen we je niets en wissen we je adres binnen ${ONBEVESTIGD_WISSEN_DAGEN} dagen.`,
    '',
    `Afmelden: ${afmeldUrl}`,
    '',
    '--',
    'Thuisplanner · mijnthuisplanner.nl',
    `Vragen? Mail ons op ${CONTACT_MAIL}.`,
  ].join('\n');
  const html = `<!doctype html><html lang="nl"><body style="font-family:system-ui,sans-serif;color:#243532;line-height:1.5">`
    + `<p>Hallo,</p><p>${escape(waarom)}</p>`
    + `<p><a href="${escape(bevestigUrl)}" style="display:inline-block;background:#176b63;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">Bevestig mijn aanmelding</a></p>`
    + `<p>De link is ${BEVESTIG_GELDIG_UUR} uur geldig. Daarna krijg je precies één e-mail: wanneer Thuisplanner officieel live gaat. Daarna verwijderen we je adres.</p>`
    + `<p>Heb je dit niet zelf ingevuld? Dan kun je deze mail negeren. Zonder bevestiging sturen we je niets en wissen we je adres binnen ${ONBEVESTIGD_WISSEN_DAGEN} dagen.</p>`
    + `<p style="font-size:13px;color:#57645f"><a href="${escape(afmeldUrl)}" style="color:#57645f">Afmelden</a></p>`
    + `<p style="font-size:13px;color:#57645f;border-top:1px solid #e7e2d9;padding-top:12px">Thuisplanner · mijnthuisplanner.nl<br>Vragen? Mail ons op <a href="mailto:${CONTACT_MAIL}" style="color:#57645f">${CONTACT_MAIL}</a>.</p></body></html>`;
  return { onderwerp, tekst, html };
}

export async function verstuur(env, fetcher, { aan, mail, afmeldUrl, sleutel }) {
  const r = await fetcher(LETTERMINT_API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-lettermint-token': env.LETTERMINT_TOKEN, 'Idempotency-Key': sleutel },
    body: JSON.stringify({
      from: env.MAIL_AFZENDER, to: [aan], subject: mail.onderwerp, text: mail.tekst, html: mail.html,
      // ⚠️ Vóór activering nagaan of Lettermint eigen headers zo doorgeeft (docs/thuisplanner-website.md, sectie 7).
      headers: { 'List-Unsubscribe': `<${afmeldUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }),
  });
  if (r.status !== 200 && r.status !== 202) throw new Error(`mail niet aangenomen (${r.status})`);
}

/** Wist onbevestigde aanmeldingen ouder dan 7 dagen. Draait bij elke aanmelding én elke nacht via de opruim-Worker
 *  (achterkant/opruimen-worker.mjs), zodat het ook gebeurt als er niemand meer aanmeldt. Geeft het aantal gewiste rijen. */
export async function ruimOp(db, nu = new Date()) {
  const r = await db.prepare("DELETE FROM aanmelding WHERE status = 'onbevestigd' AND aangemeld_op < ?").bind(plus(nu, -ONBEVESTIGD_WISSEN_DAGEN * 24 * UUR)).run();
  // Bevestigd: uiterlijk 24 maanden na de bevestiging weg, ook als de lanceringsmail er dan nog niet is.
  const grens = new Date(nu.getTime());
  grens.setUTCMonth(grens.getUTCMonth() - BEVESTIGD_BEWAREN_MAANDEN);
  const b = await db.prepare("DELETE FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op < ?").bind(grens.toISOString()).run();
  return (r.meta?.changes ?? 0) + (b.meta?.changes ?? 0);
}

/** Het maximum aantal bevestigingsmails per 24 uur (MAILS_PER_DAG_MAX, anders de standaard). */
export function mailsPerDagMax(env) {
  const n = Number(env?.MAILS_PER_DAG_MAX);
  return Number.isInteger(n) && n > 0 && n <= 1000 ? n : MAILS_PER_DAG_STANDAARD;
}

/** POST /api/lanceringsmelding */
export async function aanmelden(request, env, { fetcher = fetch, nu = new Date() } = {}) {
  if (!actief(env)) return niet(503, 'De lanceringsmelding is (nog) niet beschikbaar.');
  if (request.method !== 'POST') return niet(405, 'Alleen POST.');
  if (!eigenHerkomst(request, env)) return niet(403, 'Onbekende herkomst.');
  const f = await leesFormulier(request);
  if (!f) return naar(env, '/melding-fout');
  // Honeypot: een mens ziet dit veld niet. Doe alsof het gelukt is, en sla niets op.
  if ((f.get('website') ?? '') !== '') return naar(env, '/melding-bijna');
  const email = normaliseerEmail(f.get('email'));
  if (!email || f.get('toestemming') !== 'ja' || f.get('versie') !== env.TOESTEMMING_VERSIE) return naar(env, '/melding-fout');
  if (!(await turnstileGeldig(f.get('cf-turnstile-response'), env, fetcher))) return naar(env, '/melding-fout');

  const db = env.DB;
  const iso = nu.toISOString();
  await ruimOp(db, nu);
  const bestaand = await db.prepare('SELECT id, status, laatste_mail_op FROM aanmelding WHERE email = ?').bind(email).first();
  // Al bevestigd, of net een mail gestuurd: niets doen, wel dezelfde uitkomst tonen.
  if (bestaand && (bestaand.status === 'bevestigd' || bestaand.laatste_mail_op > plus(nu, -OPNIEUW_MAILEN_NA_MINUTEN * 60_000))) return naar(env, '/melding-bijna');
  // Daglimiet: boven het maximum geen nieuwe mail en niets opslaan; de bezoeker ziet dat het nu niet lukte.
  const recent = await db.prepare('SELECT count(*) AS n FROM aanmelding WHERE laatste_mail_op > ?').bind(plus(nu, -24 * UUR)).first();
  if ((recent?.n ?? 0) >= mailsPerDagMax(env)) return naar(env, '/melding-fout');

  const bevestig = nieuwToken();
  const afmeld = nieuwToken();
  const waarden = [await hash(bevestig), plus(nu, BEVESTIG_GELDIG_UUR * UUR), await hash(afmeld), iso, env.TOESTEMMING_VERSIE];
  if (bestaand) {
    await db.prepare('UPDATE aanmelding SET bevestig_hash = ?, bevestig_verloopt = ?, afmeld_hash = ?, laatste_mail_op = ?, toestemming_versie = ?, aangemeld_op = ? WHERE id = ?')
      .bind(...waarden, iso, bestaand.id).run();
  } else {
    await db.prepare("INSERT INTO aanmelding (email, status, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op, toestemming_versie, aangemeld_op) VALUES (?, 'onbevestigd', ?, ?, ?, ?, ?, ?)")
      .bind(email, ...waarden, iso).run();
  }
  const bevestigUrl = `${env.BASIS_URL}/api/lanceringsmelding/bevestig?t=${bevestig}`;
  const afmeldUrl = `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=${afmeld}`;
  try {
    await verstuur(env, fetcher, { aan: email, mail: bevestigingsmail({ bevestigUrl, afmeldUrl }), afmeldUrl, sleutel: `bevestig-${waarden[0].slice(0, 32)}` });
  } catch {
    // Geen mail weg = geen aanmelding: de rij gaat weg (een nieuwe) of houdt een token dat niemand heeft. De bezoeker
    // ziet dat het niet lukte en kan het opnieuw proberen; er gaat geen aanmelding stil verloren.
    if (!bestaand) await db.prepare('DELETE FROM aanmelding WHERE email = ?').bind(email).run();
    return naar(env, '/melding-fout');
  }
  return naar(env, '/melding-bijna');
}

/** De pagina met de knop (GET), met het token in een verborgen veld. */
async function knopPagina(request, env, pagina) {
  const t = new URL(request.url).searchParams.get('t') ?? '';
  if (!TOKEN.test(t)) return naar(env, '/melding-link');
  const r = await env.ASSETS.fetch(new Request(`${env.BASIS_URL}/${pagina}`));
  const html = await r.text();
  if (!r.ok || html.split('__TOKEN__').length !== 2) return niet(500, 'Pagina ontbreekt.');
  return new Response(html.replace('__TOKEN__', t), { status: 200, headers: kop({ 'Content-Type': 'text/html; charset=utf-8' }) });
}

async function tokenUit(request) {
  const uitUrl = new URL(request.url).searchParams.get('t');
  const f = await leesFormulier(request);
  const t = f?.get('t') ?? uitUrl ?? '';
  return { t: TOKEN.test(t) ? t : null, f };
}

/** GET en POST /api/lanceringsmelding/bevestig */
export async function bevestigen(request, env, { nu = new Date() } = {}) {
  if (!actief(env)) return niet(503, 'De lanceringsmelding is (nog) niet beschikbaar.');
  if (request.method === 'GET') return knopPagina(request, env, 'melding-bevestigen');
  if (request.method !== 'POST') return niet(405, 'Alleen GET of POST.');
  if (!eigenHerkomst(request, env)) return niet(403, 'Onbekende herkomst.');
  const { t } = await tokenUit(request);
  if (!t) return naar(env, '/melding-link');
  const r = await env.DB.prepare("UPDATE aanmelding SET status = 'bevestigd', bevestigd_op = ?, bevestig_hash = NULL, bevestig_verloopt = NULL WHERE bevestig_hash = ? AND status = 'onbevestigd' AND bevestig_verloopt > ?")
    .bind(nu.toISOString(), await hash(t), nu.toISOString()).run();
  return naar(env, r.meta?.changes === 1 ? '/melding-bevestigd' : '/melding-link');
}

/** GET en POST /api/lanceringsmelding/afmelden (ook RFC 8058 "one-click" vanuit het mailprogramma) */
export async function afmelden(request, env) {
  if (!actief(env)) return niet(503, 'De lanceringsmelding is (nog) niet beschikbaar.');
  if (request.method === 'GET') return knopPagina(request, env, 'melding-afmelden');
  if (request.method !== 'POST') return niet(405, 'Alleen GET of POST.');
  if (!eigenHerkomst(request, env, { zonderMag: true })) return niet(403, 'Onbekende herkomst.');
  const { t, f } = await tokenUit(request);
  if (t) await env.DB.prepare('DELETE FROM aanmelding WHERE afmeld_hash = ?').bind(await hash(t)).run();
  // Altijd dezelfde uitkomst: ook een onbekend of al gebruikt token is "afgemeld".
  if (f?.get('List-Unsubscribe') === 'One-Click') return new Response(null, { status: 200, headers: kop() });
  return naar(env, '/melding-afgemeld');
}
