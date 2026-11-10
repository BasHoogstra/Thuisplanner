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
/** Standaard maximaal zoveel bevestigingsmails van de website per 24 uur (glijdend venster), instelbaar met
 *  MAILS_PER_DAG_MAX. Dit begrenst alleen de mails van deze functie, inclusief herverzendingen. Het reserveert geen
 *  capaciteit voor de app: website en app delen het Lettermint-tegoed, en raakt dat op (of de bestedingslimiet), dan
 *  stoppen ook de mails van de app. Zie docs/thuisplanner-website.md, sectie 7. */
export const MAILS_PER_DAG_STANDAARD = 10;
export const OPNIEUW_MAILEN_NA_MINUTEN = 10;
/** Hoe lang de teltabel verzending (alleen tijdstippen) bewaard blijft: lang genoeg voor de maandtelling in het beheer. */
export const VERZENDING_BEWAREN_DAGEN = 35;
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
  // Afleverbaarheid (Outlook gaf SCL 5 bij geslaagde SPF/DKIM/DMARC): een duidelijk transactioneel onderwerp, één korte
  // belofte, de link ook als tekst, een goed gevormd html-document en een voettekst die zegt wie de afzender is.
  const onderwerp = 'Bevestig je e-mailadres voor Thuisplanner';
  const belofte = 'Bevestig je e-mailadres, dan sturen we je één bericht zodra je Thuisplanner kunt gaan gebruiken. Daarna verwijderen we je adres.';
  const waarom = `Je krijgt deze mail omdat dit adres op mijnthuisplanner.nl is ingevuld. Was jij dat niet? Dan hoef je niets te doen: zonder bevestiging sturen we niets en wissen we het adres binnen ${ONBEVESTIGD_WISSEN_DAGEN} dagen.`;
  const wie = 'Thuisplanner, de gezinsplanner voor agenda, taken en boodschappen';
  const tekst = [
    'Hallo,',
    '',
    belofte,
    '',
    `Bevestig je e-mailadres met deze link (${BEVESTIG_GELDIG_UUR} uur geldig):`,
    bevestigUrl,
    '',
    waarom,
    '',
    '--',
    `${wie} · mijnthuisplanner.nl`,
    `Vragen? Antwoord gewoon op deze mail of schrijf naar ${CONTACT_MAIL}.`,
    `Afmelden: ${afmeldUrl}`,
  ].join('\n');
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(onderwerp)}</title></head>`
    + `<body style="margin:0;padding:24px 16px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#243532;line-height:1.55;font-size:16px"><div style="max-width:520px;margin:0 auto">`
    + `<p>Hallo,</p><p>${escape(belofte)}</p>`
    + `<p><a href="${escape(bevestigUrl)}" style="display:inline-block;background:#176b63;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">Bevestig mijn e-mailadres</a></p>`
    + `<p>Werkt de knop niet? Open dan deze link:<br><a href="${escape(bevestigUrl)}" style="color:#176b63;word-break:break-all">${escape(bevestigUrl)}</a><br>De link is ${BEVESTIG_GELDIG_UUR} uur geldig.</p>`
    + `<p>${escape(waarom)}</p>`
    + `<p style="font-size:14px;color:#57645f;border-top:1px solid #e7e2d9;padding-top:12px;margin-top:24px">${escape(wie)} · <a href="https://mijnthuisplanner.nl" style="color:#57645f">mijnthuisplanner.nl</a><br>`
    + `Vragen? Antwoord gewoon op deze mail of schrijf naar <a href="mailto:${CONTACT_MAIL}" style="color:#57645f">${CONTACT_MAIL}</a>.<br>`
    + `<a href="${escape(afmeldUrl)}" style="color:#57645f">Afmelden</a></p></div></body></html>`;
  return { onderwerp, tekst, html };
}

/** De inhoud van het verzoek aan Lettermint, als tekst. Steeds dezelfde bij dezelfde invoer: de lanceringsmail legt er de
 *  hash van vast, zodat een herhaling aantoonbaar precies dezelfde inhoud heeft. Antwoorden gaan naar het contactadres
 *  (Reply-To), want het verzenddomein mail.mijnthuisplanner.nl ontvangt zelf geen mail. */
export function mailVerzoek(env, { aan, mail, afmeldUrl }) {
  return JSON.stringify({
    from: env.MAIL_AFZENDER, to: [aan], reply_to: [CONTACT_MAIL], subject: mail.onderwerp, text: mail.tekst, html: mail.html,
    headers: { 'List-Unsubscribe': `<${afmeldUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

/**
 * Verstuurt één mail via Lettermint en geeft de uitkomst: 'verzonden', 'geweigerd' (zeker niet aangenomen) of 'onzeker'
 * (misschien wel aangenomen: time-out, netwerkfout, 5xx, of 409 omdat hetzelfde verzoek nog loopt). Bij 'onzeker' wordt
 * precies hetzelfde verzoek één keer opnieuw gestuurd: Lettermint geeft bij dezelfde Idempotency-Key en dezelfde inhoud
 * binnen 24 uur het eerdere antwoord terug, zonder tweede mail (docs: platform/emails/idempotency).
 * Na een onzekere poging (ook een eerdere, in een vorige ronde: eerderOnzeker) bewijst een weigering niet meer dat er
 * niets is aangekomen (bijvoorbeeld een 429 vóór de idempotentiecontrole); de uitkomst blijft dan 'onzeker'.
 */
export async function verstuur(env, fetcher, { aan, mail, afmeldUrl, sleutel, eerderOnzeker = false, timeoutMs = 0 }) {
  const body = mailVerzoek(env, { aan, mail, afmeldUrl });
  const verzoek = () => fetcher(LETTERMINT_API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-lettermint-token': env.LETTERMINT_TOKEN, 'Idempotency-Key': sleutel },
    body,
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
  let onzeker = eerderOnzeker;
  for (let poging = 0; poging < 2; poging++) {
    let uitkomst;
    try {
      uitkomst = providerUitkomst((await verzoek()).status);
    } catch {
      uitkomst = 'onzeker';
    }
    if (uitkomst === 'verzonden') return 'verzonden';
    if (uitkomst === 'geweigerd') return onzeker ? 'onzeker' : 'geweigerd';
    onzeker = true;
  }
  return 'onzeker';
}

/** 200/202: verzonden. 409 (loopt nog), 408, 5xx: onzeker. Overige 4xx (400, 401, 403, 422, 429 ...): geweigerd. */
export function providerUitkomst(status) {
  if (status === 200 || status === 202) return 'verzonden';
  if (status === 409 || status === 408 || status >= 500) return 'onzeker';
  if (status >= 400) return 'geweigerd';
  return 'onzeker';
}

/** Wist onbevestigde aanmeldingen ouder dan 7 dagen en bevestigde 24 maanden na de bevestiging. Draait bij elke
 *  aanmelding én elke nacht via de opruim-Worker (achterkant/opruimen-worker.mjs), zodat het ook gebeurt als er niemand
 *  meer aanmeldt. Geeft het aantal gewiste aanmeldingen. */
export async function ruimOp(db, nu = new Date()) {
  const r = await db.prepare("DELETE FROM aanmelding WHERE status = 'onbevestigd' AND aangemeld_op < ?").bind(plus(nu, -ONBEVESTIGD_WISSEN_DAGEN * 24 * UUR)).run();
  // Bevestigd: uiterlijk 24 maanden na de bevestiging weg, ook als de lanceringsmail er dan nog niet is.
  const grens = new Date(nu.getTime());
  grens.setUTCMonth(grens.getUTCMonth() - BEVESTIGD_BEWAREN_MAANDEN);
  const b = await db.prepare("DELETE FROM aanmelding WHERE status = 'bevestigd' AND bevestigd_op < ?").bind(grens.toISOString()).run();
  // De teltabel van de daglimiet bevat geen persoonsgegevens; alleen oude tijdstippen opruimen.
  await db.prepare('DELETE FROM verzending WHERE op < ?').bind(plus(nu, -VERZENDING_BEWAREN_DAGEN * 24 * UUR)).run();
  // De verzendstatus van de lanceringsmail hoort bij een aanmelding; is die weg (afgemeld, gewist), dan ook de status.
  await db.prepare('DELETE FROM lanceringspoging WHERE aanmelding_id NOT IN (SELECT id FROM aanmelding)').run();
  return (r.meta?.changes ?? 0) + (b.meta?.changes ?? 0);
}

/** Reserveert atomair één plek binnen de daglimiet (één SQL-opdracht, dus ook bij gelijktijdige verzoeken nooit erover).
 *  Geeft de id van de reservering, of null als de limiet bereikt is. */
export async function reserveerMail(db, env, nu = new Date()) {
  const r = await db.prepare('INSERT INTO verzending (op) SELECT ? WHERE (SELECT count(*) FROM verzending WHERE op > ?) < ?')
    .bind(nu.toISOString(), plus(nu, -24 * UUR), mailsPerDagMax(env)).run();
  return r.meta?.changes === 1 ? r.meta.last_row_id : null;
}

/**
 * Het herstelpunt na een herstel van de database (tabel herstel), of '' als er geen is. Een bevestigde aanmelding met een
 * bevestiging op of vóór dat punt is geblokkeerd: zij krijgt geen lanceringsmail, omdat een afmelding van na het
 * herstelpunt verloren kan zijn gegaan. Alleen de bezoeker zelf heft dat op, door opnieuw aan te melden en te bevestigen.
 */
export async function herstelpunt(db) {
  return (await db.prepare('SELECT herstelpunt FROM herstel WHERE id = 1').first())?.herstelpunt ?? '';
}
export const isGeblokkeerd = (rij, punt) => !!punt && rij.status === 'bevestigd' && rij.bevestigd_op <= punt;

const KOLOMMEN = 'id, status, bevestigd_op, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op, toestemming_versie, aangemeld_op';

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
  const bestaand = await db.prepare(`SELECT ${KOLOMMEN} FROM aanmelding WHERE email = ?`).bind(email).first();
  const geblokkeerd = bestaand ? isGeblokkeerd(bestaand, await herstelpunt(db)) : false;
  // Al bevestigd (en niet geblokkeerd na een herstel), of net een mail gestuurd: niets doen, wel dezelfde uitkomst tonen.
  if (bestaand && ((bestaand.status === 'bevestigd' && !geblokkeerd) || bestaand.laatste_mail_op > plus(nu, -OPNIEUW_MAILEN_NA_MINUTEN * 60_000))) return naar(env, '/melding-bijna');
  // Daglimiet: eerst een plek reserveren (telt elke mail, ook herverzendingen).
  const plek = await reserveerMail(db, env, nu);
  if (plek == null) return naar(env, '/melding-fout');
  const geefPlekVrij = () => db.prepare('DELETE FROM verzending WHERE id = ?').bind(plek).run();

  const bevestig = nieuwToken();
  const afmeld = nieuwToken();
  const bevestigHash = await hash(bevestig);
  const waarden = [bevestigHash, plus(nu, BEVESTIG_GELDIG_UUR * UUR), await hash(afmeld), iso, env.TOESTEMMING_VERSIE, iso];
  // Opslaan met "vergelijk en wijzig": alleen als niemand de aanmelding intussen heeft veranderd (een gelijktijdig verzoek
  // voor hetzelfde adres, een bevestiging). Lukt dat niet, dan verstuurt dit verzoek niets.
  const opgeslagen = bestaand
    ? await db.prepare("UPDATE aanmelding SET status = 'onbevestigd', bevestigd_op = NULL, bevestig_hash = ?, bevestig_verloopt = ?, afmeld_hash = ?, laatste_mail_op = ?, toestemming_versie = ?, aangemeld_op = ? WHERE id = ? AND status = ? AND laatste_mail_op = ? AND bevestigd_op IS ?")
      .bind(...waarden, bestaand.id, bestaand.status, bestaand.laatste_mail_op, bestaand.bevestigd_op).run()
    : await db.prepare("INSERT INTO aanmelding (email, status, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op, toestemming_versie, aangemeld_op) VALUES (?, 'onbevestigd', ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING")
      .bind(email, ...waarden).run();
  if (opgeslagen.meta?.changes !== 1) {
    await geefPlekVrij();
    return naar(env, '/melding-bijna');
  }

  const bevestigUrl = `${env.BASIS_URL}/api/lanceringsmelding/bevestig?t=${bevestig}`;
  const afmeldUrl = `${env.BASIS_URL}/api/lanceringsmelding/afmelden?t=${afmeld}`;
  const uitkomst = await verstuur(env, fetcher, { aan: email, mail: bevestigingsmail({ bevestigUrl, afmeldUrl }), afmeldUrl, sleutel: `bevestig-${bevestigHash.slice(0, 32)}` });
  if (uitkomst === 'verzonden') return naar(env, '/melding-bijna');
  if (uitkomst === 'onzeker') {
    // Misschien wel bezorgd: de nieuwe gegevens blijven staan (zodat de links in een eventueel ontvangen mail werken) en
    // de plek blijft geteld. De bezoeker ziet "Bijna klaar"; die pagina zegt ook wat te doen als er geen mail komt.
    return naar(env, '/melding-bijna');
  }
  // Zeker geweigerd: de plek komt vrij en de aanmelding wordt teruggezet, maar alleen als zij nog precies van dit verzoek
  // is (zelfde bevestigingshash, nog onbevestigd). Een nieuwere aanmelding of een bevestiging wordt nooit overschreven.
  await geefPlekVrij();
  if (!bestaand) {
    await db.prepare("DELETE FROM aanmelding WHERE email = ? AND bevestig_hash = ? AND status = 'onbevestigd'").bind(email, bevestigHash).run();
  } else {
    await db.prepare("UPDATE aanmelding SET status = ?, bevestigd_op = ?, bevestig_hash = ?, bevestig_verloopt = ?, afmeld_hash = ?, laatste_mail_op = ?, toestemming_versie = ?, aangemeld_op = ? WHERE id = ? AND bevestig_hash = ? AND status = 'onbevestigd'")
      .bind(bestaand.status, bestaand.bevestigd_op, bestaand.bevestig_hash, bestaand.bevestig_verloopt, bestaand.afmeld_hash, bestaand.laatste_mail_op, bestaand.toestemming_versie, bestaand.aangemeld_op, bestaand.id, bevestigHash).run();
  }
  return naar(env, '/melding-fout');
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
