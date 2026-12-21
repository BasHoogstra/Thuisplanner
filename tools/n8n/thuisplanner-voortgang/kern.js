// Kern van de n8n-workflow "thuisplanner · voortgang" (alleen lezen).
//
// Haalt de stand van een GitHub-repository op (openbare API, zonder token) en maakt één overzicht met de gewenste
// actuele stand: acties voor Bas, werk voor de AI en opgeleverd werk. De technische beoordeling per PR komt uit de
// bestaande poortwachter (tools/automerge, logboek-issue met het datablok `automatisch-mergen-data:v1`); hier wordt
// die niet opnieuw gebouwd. Alleen voor PR's die de poortwachter naar Bas stuurt, kijkt deze kern gericht of CI en de
// Codex-review van de laatste commit klaar zijn, zodat Bas pas een kaart krijgt als er echt iets te beoordelen is.
//
// Dit bestand is gewoon JavaScript zonder imports: maak-workflow.mjs plakt het ongewijzigd in de Code-node van n8n.
// GitHub-tekst (titels, beschrijvingen, reacties) is onvertrouwde invoer: hij gaat alleen ingekort en opgeschoond,
// in vaste velden, naar buiten. Links worden zelf opgebouwd uit gevalideerde nummers.

/* eslint-disable no-var */
var SCHEMA_VERSIE = 1;
var CODEX_BOT = 'chatgpt-codex-connector[bot]';
var CODEX_STAAT = /^\s*<!--\s*codex-pull-request-review-summary\s*-->\s*<!--\s*codex-review-state:v1\s+(\{[\s\S]*?\})\s*-->/;
// Zelfde vorm als de producent (tools/automerge/ronde.mjs): de markering en het datablok staan aan het begin.
var LOGBOEK_DATA = /^<!-- automatisch-mergen-logboek:v1 -->\r?\n<!-- automatisch-mergen-data:v1 ([^\r\n]*?) -->\r?\n/;
var BLOKKADE = /(niet\s+(mergen|samenvoegen|vóór|voor\s+\d))|(do\s+not\s+merge)|(niet\s+klaar\s+om)/i;
var BLOKKADE_TITEL = /\bwip\b/i;
// "Niet mergen zonder (apart) besluit/akkoord (van Bas)" is in deze repo de standaardzin voor "Bas beslist": geen
// blokkade. Alleen precies die formulering valt weg; wat er in dezelfde zin nog volgt, telt gewoon mee.
var GEEN_BLOKKADE = /niet\s+mergen\s+zonder\s+(een\s+)?((apart|expliciet|eigen)\s+)?(besluit|akkoord)(\s+van\s+(bas|de\s+eigenaar|de\s+producteigenaar))?/gi;
var OPGELEVERD_DAGEN = 7;
// De poortwachter draait direct na elke CI-run en Codex-review, en verder als vangnet (GitHub start dat op rustige
// momenten maar om de 3 tot 6 uur). Een ouder logboek klopt dus nog zolang er niets veranderde; een nieuwe commit valt
// op doordat `kop` dan niet meer klopt. Voor een merge-advies geldt een strengere grens.
var LOGBOEK_MAX_MINUTEN = 12 * 60;
var MERGE_ADVIES_MAX_MINUTEN = 3 * 60;
var KLOK_MARGE_MINUTEN = 5;
var CACHE_MAX_MINUTEN = 60;
var RESERVE_VERZOEKEN = 5;

/** Categorieën voor de redenen van de poortwachter, in eigen woorden (geen bestandspaden of codefragmenten). */
var REDEN_CATEGORIEEN = [
  ['database', /databasewijziging|databaseclient/i, 'database'],
  ['inloggen', /inloggen, sessie|service worker/i, 'inloggen, sessie of opstarten'],
  ['gevoelig', /gevoelig onderwerp|gevoelige code/i, 'gevoelig onderwerp of gevoelige code'],
  ['kompas', /productkompas|roadmap/i, 'productkompas of roadmap'],
  ['bindend', /bindende documentatie/i, 'bindende documentatie'],
  ['workflows', /GitHub-workflows/i, 'GitHub-workflows'],
  ['buiten_paden', /buiten de paden/i, 'buiten de automatische paden'],
  ['omvang', /grote functionele wijziging|veel bestanden|600 functionele regels/i, 'grote wijziging'],
  ['titel', /titel noemt een onderwerp/i, 'onderwerp dat altijd naar Bas gaat'],
];

/** Codes van de poortwachter voor "wachten" die we doorgeven (andere codes worden "overig"). */
// Gelijk aan de wacht()-codes in tools/automerge/beslis.mjs (staging, 19 december 2026).
var WACHT_CODES = [
  'achter', 'basis-onbekend', 'check-bezig', 'check-niet-gedraaid', 'check-ontbreekt', 'check-rood',
  'codex-beveiliging-bezig', 'codex-bevindingen', 'codex-bezig', 'codex-ontbreekt', 'codex-oud', 'concept', 'conflict',
  'mergebaar-onbekend', 'niet-open', 'open-draden', 'staging-bezig', 'status-bezig', 'status-rood', 'wijzigingen-gevraagd',
];

function schoon(tekst, max) {
  var s = String(tekst == null ? '' : tekst)
    .replace(/[\u0000-\u001f\u007f<>`]/g, ' ')
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/\s+/g, ' ')
    .trim();
  var m = max || 120;
  return s.length > m ? s.slice(0, m - 1).trimEnd() + '…' : s;
}

function heeftBlokkade(tekst) {
  return BLOKKADE.test(String(tekst == null ? '' : tekst).replace(GEEN_BLOKKADE, ' '));
}

function prGeblokkeerd(pr) {
  return heeftBlokkade(pr.title) || heeftBlokkade(pr.body) || BLOKKADE_TITEL.test(String(pr.title || ''));
}

function isNummer(n) {
  return Number.isInteger(n) && n > 0 && n < 1e7;
}

function isSha(s) {
  return typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);
}

function prUrl(repo, n) {
  return 'https://github.com/' + repo + '/pull/' + n;
}

/** Leest het datablok van het logboek-issue. Geeft null als het ontbreekt of onleesbaar is. */
function leesLogboek(body) {
  var m = String(body == null ? '' : body).match(LOGBOEK_DATA);
  if (!m) return null;
  try {
    var d = JSON.parse(m[1]);
    if (!d || d.versie !== 1 || typeof d.bijgewerkt !== 'string') return null;
    var lijsten = ['uitzonderingen', 'wachten', 'klaar'];
    for (var i = 0; i < lijsten.length; i++) {
      var l = d[lijsten[i]];
      if (!Array.isArray(l) || !l.every(function (x) { return x && isNummer(x.pr); })) return null;
    }
    if (d.fouten != null && !Array.isArray(d.fouten)) return null;
    return d;
  } catch (e) {
    return null;
  }
}

/** Waarom het logboek nu niet te gebruiken is (tekst), of null als het betrouwbaar is. */
function logboekProbleem(logboek, nu) {
  if (!logboek) return 'Het logboek van de poortwachter is niet te lezen.';
  var ouderdom = minutenTussen(logboek.bijgewerkt, nu);
  if (!(ouderdom <= LOGBOEK_MAX_MINUTEN && ouderdom >= -KLOK_MARGE_MINUTEN)) {
    return 'Het logboek van de poortwachter is niet actueel (ouder dan ' + LOGBOEK_MAX_MINUTEN / 60 + ' uur of in de toekomst).';
  }
  if (Array.isArray(logboek.fouten) && logboek.fouten.length > 0) {
    return 'De laatste ronde van de poortwachter had fouten; het oordeel kan onvolledig zijn.';
  }
  return null;
}

/** PR-nummers die in meer dan één lijst van het logboek staan (tegenstrijdig oordeel). */
function dubbelBeoordeeld(logboek) {
  var gezien = {};
  var dubbel = {};
  ['uitzonderingen', 'klaar', 'wachten'].forEach(function (lijst) {
    logboek[lijst].forEach(function (x) {
      if (gezien[x.pr]) dubbel[x.pr] = true;
      gezien[x.pr] = true;
    });
  });
  return dubbel;
}

function redenCategorieen(redenen) {
  var uit = [];
  (Array.isArray(redenen) ? redenen : []).forEach(function (r) {
    var gevonden = false;
    REDEN_CATEGORIEEN.forEach(function (c) {
      if (c[1].test(String(r))) {
        gevonden = true;
        if (uit.indexOf(c[2]) < 0) uit.push(c[2]);
      }
    });
    if (!gevonden && uit.indexOf('overig') < 0) uit.push('overig');
  });
  return uit;
}

/** CI-stand van één commit uit de check-runs: success | failure | migratie | bezig | ontbreekt | onbekend. */
function ciStand(checkRuns) {
  if (!checkRuns || !Array.isArray(checkRuns.check_runs)) return 'onbekend';
  var runs = checkRuns.check_runs;
  if (runs.length === 0) return checkRuns.total_count === 0 ? 'ontbreekt' : 'onbekend';
  if (typeof checkRuns.total_count === 'number' && checkRuns.total_count > runs.length) return 'onbekend';
  if (runs.some(function (r) { return r.status !== 'completed'; })) return 'bezig';
  var rood = runs.filter(function (r) { return r.conclusion !== 'success' && r.conclusion !== 'skipped'; });
  // Alleen migraties-online faalt: de uitrolblokkade, meestal omdat de migratie van deze PR nog niet online staat.
  if (rood.length > 0) {
    return rood.every(function (r) { return r.name === 'migraties-online' && r.conclusion === 'failure'; }) ? 'migratie' : 'failure';
  }
  // Strenger dan "niets rood": minstens één echte success en de altijd verplichte check van de poortwachter.
  // (De padafhankelijke verplichte checks kent alleen de poortwachter; zie README, beperking.)
  var geslaagd = runs.filter(function (r) { return r.conclusion === 'success'; });
  if (geslaagd.length === 0) return 'ontbreekt';
  if (!geslaagd.some(function (r) { return r.name === 'migraties-online'; })) return 'ontbreekt';
  return 'success';
}

/**
 * Codex-stand van één commit uit de PR-reacties: schoon | bevindingen | bezig | ontbreekt | onbekend.
 * Alleen de samenvatting van de Codex-bot telt, en alleen als die over precies deze commit gaat.
 */
function codexStand(reacties, sha) {
  if (!Array.isArray(reacties)) return 'onbekend';
  if (reacties.length >= 100) return 'onbekend';
  var vanCodex = reacties.filter(function (r) {
    return r && r.user && r.user.login === CODEX_BOT && r.user.type === 'Bot' && typeof r.body === 'string' && /codex-review-state:v1/.test(r.body);
  });
  if (vanCodex.length === 0) return 'ontbreekt';
  if (vanCodex.length > 1) return 'onbekend';
  var m = vanCodex[0].body.match(CODEX_STAAT);
  if (!m) return 'onbekend';
  var staat;
  try { staat = JSON.parse(m[1]); } catch (e) { return 'onbekend'; }
  var cr = staat && staat.code_review;
  if (!cr || cr.commit_sha !== sha) return 'ontbreekt';
  if (cr.status !== 'completed') return 'bezig';
  if (cr.has_any_findings !== false || cr.has_unresolved_findings !== false) return 'bevindingen';
  // Beveiligingsreview zoals de poortwachter: niet gedraaid (alles null) is in orde; bevindingen tellen altijd.
  var sr = staat.security_review || {};
  if (sr.has_any_findings === true || sr.has_unresolved_findings === true) return 'bevindingen';
  var srGedraaid = sr.status != null || sr.commit_sha != null || sr.has_any_findings != null || sr.has_unresolved_findings != null;
  if (srGedraaid && (sr.commit_sha !== sha || sr.status !== 'completed' || sr.has_any_findings !== false)) return 'bezig';
  return 'schoon';
}

function minutenTussen(a, b) {
  return (Date.parse(b) - Date.parse(a)) / 60000;
}

/**
 * Bouwt het overzicht uit opgehaalde gegevens (pure functie, geen netwerk).
 * invoer: { repo, project, nu, runId, logboekBody, openPrs, geslotenPrs, details: { [pr]: { sha, ci, codex } },
 *           fouten: [], onvolledig: bool }
 */
function bouwOverzicht(invoer) {
  var repo = invoer.repo;
  var fouten = (invoer.fouten || []).slice();
  var volledig = !invoer.onvolledig;
  var nu = invoer.nu;
  var logboek = invoer.logboekBody == null ? null : leesLogboek(invoer.logboekBody);
  // Een logboek is alleen betrouwbaar als het leesbaar, recent (niet in de toekomst) en zonder fouten is. Anders geen
  // enkel oordeel eruit gebruiken: de PR's die ervan afhangen worden "onbekend" (kaarten blijven zoals ze zijn).
  var probleem = logboekProbleem(logboek, nu);
  var logboekBetrouwbaar = probleem === null;
  if (probleem) fouten.push(probleem);
  if (!logboekBetrouwbaar) volledig = false;
  var openPrs = Array.isArray(invoer.openPrs) ? invoer.openPrs : null;
  if (!openPrs) {
    fouten.push('De open PR\'s zijn niet opgehaald.');
    volledig = false;
    openPrs = [];
  }
  var details = invoer.details || {};

  var basActies = [];
  var aiWerk = [];
  var onbekend = [];
  var perPr = {};
  var dubbel = logboekBetrouwbaar ? dubbelBeoordeeld(logboek) : {};
  if (logboekBetrouwbaar) {
    logboek.uitzonderingen.forEach(function (u) { if (isNummer(u.pr)) perPr[u.pr] = { soort: 'bas', item: u }; });
    logboek.klaar.forEach(function (k) { if (isNummer(k.pr) && !perPr[k.pr]) perPr[k.pr] = { soort: 'klaar', item: k }; });
    logboek.wachten.forEach(function (w) { if (isNummer(w.pr) && !perPr[w.pr]) perPr[w.pr] = { soort: 'wachten', item: w }; });
  }

  openPrs.forEach(function (pr) {
    var n = pr && pr.number;
    if (!isNummer(n)) return;
    var sha = pr.head && pr.head.sha;
    var basis = {
      pr: n,
      titel: schoon(pr.title),
      url: prUrl(repo, n),
      concept: pr.draft === true,
      doeltak: schoon(pr.base && pr.base.ref, 60),
      commit: isSha(sha) ? sha.slice(0, 7) : null,
    };
    var ai = function (soort, extra) {
      aiWerk.push(Object.assign({ sleutel: 'pr-' + n + '-' + soort + (basis.commit ? '-' + basis.commit : ''), soort: soort }, basis, extra || {}));
    };
    var bas = function (soort, extra) {
      basActies.push(Object.assign({ sleutel: 'pr-' + n + '-' + soort + '-' + basis.commit, soort: soort }, basis, extra || {}));
    };

    if (!isSha(sha)) { onbekend.push(n); return; }
    if (prGeblokkeerd(pr)) { ai('geparkeerd'); return; }
    var naarStaging = pr.base && pr.base.ref === 'thuisplanner-staging';
    if (naarStaging && (!logboekBetrouwbaar || dubbel[n])) { onbekend.push(n); return; }
    var oordeel = perPr[n];
    if (!oordeel) { ai('niet_beoordeeld'); return; }
    if (oordeel.soort === 'wachten') {
      var codes = (Array.isArray(oordeel.item.redenen) ? oordeel.item.redenen : []).map(function (c) {
        return WACHT_CODES.indexOf(c) >= 0 ? c : 'overig';
      });
      ai('wachten', { redenen: codes.filter(function (c, i) { return codes.indexOf(c) === i; }) });
      return;
    }
    if (oordeel.item.kop !== sha) { ai('logboek_achter'); return; }
    if (oordeel.soort === 'klaar') {
      // Alleen een merge-advies als de PR nu nog steeds geen concept is en naar staging gaat.
      // Veranderd sinds de poortwachter keek: geen advies, de oude kaart vervalt.
      if (pr.draft !== false || !naarStaging) { ai('logboek_achter'); return; }
      if (minutenTussen(logboek.bijgewerkt, nu) > MERGE_ADVIES_MAX_MINUTEN) { onbekend.push(n); return; }
      bas('merge_akkoord_mogelijk');
      return;
    }
    // Uitzondering: alleen naar Bas als CI en Codex voor deze commit klaar en schoon zijn.
    var d = details[n];
    if (!d || d.sha !== sha) { onbekend.push(n); return; }
    if (d.ci === 'onbekend' || d.codex === 'onbekend') { onbekend.push(n); return; }
    if (d.ci === 'failure') { ai('ci_rood'); return; }
    if (d.ci === 'migratie') { ai('wacht_op_migratie'); return; }
    if (d.ci === 'bezig') { ai('ci_bezig'); return; }
    if (d.ci === 'ontbreekt') { ai('ci_ontbreekt'); return; }
    if (d.codex === 'bevindingen') { ai('codex_bevindingen'); return; }
    if (d.codex !== 'schoon') { ai('codex_ontbreekt'); return; }
    bas('beoordeling_nodig', { redenen: redenCategorieen(oordeel.item.redenen) });
  });

  var opgeleverd = [];
  var gesloten = Array.isArray(invoer.geslotenPrs) ? invoer.geslotenPrs : null;
  var opgeleverdVolledig = !!gesloten && !invoer.opgeleverdOnvolledig;
  if (!gesloten) {
    fouten.push('De gesloten PR\'s zijn niet opgehaald.');
    volledig = false;
    gesloten = [];
  }
  gesloten.forEach(function (pr) {
    if (!pr || !isNummer(pr.number) || !pr.merged_at) return;
    var dagen = minutenTussen(pr.merged_at, nu) / 1440;
    if (!(dagen >= 0 && dagen <= OPGELEVERD_DAGEN)) return;
    var tak = pr.base && pr.base.ref;
    opgeleverd.push({
      id: 'gh-thuisplanner-pr-' + pr.number,
      pr: pr.number,
      titel: schoon(pr.title),
      url: prUrl(repo, pr.number),
      doeltak: schoon(tak, 60),
      fase: tak === 'thuisplanner-staging' ? 'gemerged naar staging' : tak === 'main' ? 'gemerged naar main' : 'gemerged',
      op: String(pr.merged_at).slice(0, 10),
    });
  });
  opgeleverd.sort(function (a, b) { return a.op < b.op ? 1 : a.op > b.op ? -1 : b.pr - a.pr; });

  basActies.sort(function (a, b) { return a.pr - b.pr; });
  aiWerk.sort(function (a, b) { return a.pr - b.pr; });
  return {
    schema_versie: SCHEMA_VERSIE,
    project: invoer.project,
    repo: repo,
    run_id: invoer.runId,
    gegenereerd_iso: nu,
    bron_bijgewerkt_iso: logboek ? logboek.bijgewerkt : null,
    volledig: volledig,
    fouten: fouten.map(function (f) { return schoon(f, 200); }),
    bas_acties: basActies,
    ai_werk: aiWerk,
    onbekend: onbekend.sort(function (a, b) { return a - b; }),
    opgeleverd: opgeleverd,
    opgeleverd_volledig: opgeleverdVolledig,
  };
}

/**
 * Haalt alles op en bouwt het overzicht. `haal(pad)` doet een GET op https://api.github.com + pad en geeft
 * { status, headers, body } terug (body al als JSON). `cache` wordt bijgewerkt (alleen een cache, geen bron van
 * waarheid: zonder cache klopt de uitkomst ook, het kost dan alleen meer verzoeken).
 */
async function verzamel(opties) {
  var repo = opties.repo;
  var haal = opties.haal;
  var cache = opties.cache || {};
  var nu = opties.nu;
  var fouten = [];
  var onvolledig = false;
  var resterend = null;

  async function get(pad) {
    var r = await haal(pad);
    var h = r.headers || {};
    var rest = Number(h['x-ratelimit-remaining']);
    if (!Number.isNaN(rest)) resterend = rest;
    if (r.status !== 200) throw new Error('GitHub gaf ' + r.status + ' op ' + pad.replace(/\?.*$/, ''));
    return r.body;
  }
  async function probeer(pad) {
    try { return await get(pad); } catch (e) { fouten.push(e.message); onvolledig = true; return null; }
  }

  var basis = '/repos/' + repo;
  var issue = await probeer(basis + '/issues/' + opties.logboekIssue);
  var open = await probeer(basis + '/pulls?state=open&per_page=100');
  if (Array.isArray(open) && open.length >= 100) { fouten.push('Meer dan 99 open PR\'s; niet alles is gelezen.'); onvolledig = true; }
  var gesloten = await probeer(basis + '/pulls?state=closed&sort=updated&direction=desc&per_page=100');
  // Een volle pagina waarvan de laatste nog binnen de periode valt: er kunnen meer recente merges zijn.
  var opgeleverdOnvolledig = false;
  if (Array.isArray(gesloten) && gesloten.length >= 100) {
    var laatste = gesloten[gesloten.length - 1];
    if (!(laatste && minutenTussen(laatste.updated_at, nu) / 1440 > OPGELEVERD_DAGEN)) {
      opgeleverdOnvolledig = true;
      fouten.push('Meer dan 99 recent bijgewerkte gesloten PR\'s; opgeleverd is mogelijk niet compleet.');
    }
  }

  var logboek = issue ? leesLogboek(issue.body) : null;
  var details = {};
  var nieuweCache = {};
  if (logboekProbleem(logboek, nu) === null && Array.isArray(open)) {
    var heads = {};
    open.forEach(function (pr) { if (pr && isNummer(pr.number) && pr.head && isSha(pr.head.sha)) heads[pr.number] = pr.head.sha; });
    var nodig = logboek.uitzonderingen.filter(function (u) { return isNummer(u.pr) && heads[u.pr] && u.kop === heads[u.pr]; });
    for (var i = 0; i < nodig.length; i++) {
      var n = nodig[i].pr;
      var sha = heads[n];
      var sleutel = n + ':' + sha;
      var c = cache[sleutel];
      var vers = c && minutenTussen(c.opgehaald, nu) <= CACHE_MAX_MINUTEN;
      var definitief = c && c.ci !== 'bezig' && c.ci !== 'onbekend' && c.ci !== 'ontbreekt' && c.codex !== 'bezig' && c.codex !== 'onbekend' && c.codex !== 'ontbreekt';
      if (vers && definitief) {
        details[n] = { sha: sha, ci: c.ci, codex: c.codex };
        nieuweCache[sleutel] = c;
        continue;
      }
      if (resterend !== null && resterend < RESERVE_VERZOEKEN + 2) {
        if (fouten.indexOf('Te weinig GitHub-verzoeken over; niet elke PR is bekeken.') < 0) fouten.push('Te weinig GitHub-verzoeken over; niet elke PR is bekeken.');
        continue;
      }
      var runs = await probeer(basis + '/commits/' + sha + '/check-runs?per_page=100');
      var reacties = await probeer(basis + '/issues/' + n + '/comments?per_page=100');
      var d = { sha: sha, ci: ciStand(runs), codex: codexStand(reacties, sha) };
      details[n] = d;
      nieuweCache[sleutel] = { ci: d.ci, codex: d.codex, opgehaald: nu };
    }
  }
  // Mislukte basisverzoeken maakt bouwOverzicht onvolledig (null-invoer); mislukte detailverzoeken maken alleen die
  // PR's onbekend, niet de hele ronde.
  var overzicht = bouwOverzicht({
    repo: repo,
    project: opties.project,
    nu: nu,
    runId: opties.runId,
    logboekBody: issue ? issue.body : null,
    openPrs: open,
    geslotenPrs: gesloten,
    details: details,
    fouten: fouten,
    onvolledig: Array.isArray(open) && open.length >= 100,
    opgeleverdOnvolledig: opgeleverdOnvolledig,
  });
  overzicht.github_verzoeken_over = resterend;
  return { overzicht: overzicht, cache: nieuweCache };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { bouwOverzicht: bouwOverzicht, verzamel: verzamel, leesLogboek: leesLogboek, ciStand: ciStand, codexStand: codexStand, schoon: schoon, redenCategorieen: redenCategorieen, heeftBlokkade: heeftBlokkade };
}
