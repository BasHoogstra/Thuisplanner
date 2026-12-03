// Automatisch mergen: het oordeel over één pull request (docs/automatisch-mergen.md).
//
// Puur: geen netwerk, geen klok. `beoordeel(gegevens)` geeft
//   { besluit: 'mergen' | 'wachten' | 'bas', redenen: [{ soort, code, tekst }], samenvatting }
// - 'bas':     een uitzondering; alleen Bas kan deze PR mergen (risico, of iets dat de automatisering niet kan beoordelen);
// - 'wachten': nog niet klaar, maar de maker kan het zelf oplossen (CI, Codex, open draad, achter op de basis);
// - 'mergen':  alle voorwaarden zijn aantoonbaar vervuld.
// Een 'bas'-reden gaat altijd vóór 'wachten'. Wat niet te lezen is, telt nooit als geslaagd.

import {
  ALTIJD_BAS,
  BASISTAK,
  CI_APP,
  CLOUDFLARE_APP,
  CODEX_BOT,
  GESLAAGD,
  GEVOELIGE_INHOUD,
  GEVOELIGE_PADWOORDEN,
  GRENZEN,
  LABELS_BAS,
  PLAFOND_PER_DAG,
  VERPLICHT_GESLAAGD,
  TITELWOORDEN_BAS,
  TOEGESTAAN,
  VERPLICHTE_CHECKS,
} from './regels.mjs';

const CODEX_STAAT = /<!--\s*codex-review-state:v1\s+(\{[\s\S]*?\})\s*-->/;
// De echte samenvatting van Codex begint met deze twee merkers. Een antwoord van Codex dat (op verzoek) een
// statusregel ergens in de tekst herhaalt, heeft die vorm niet.
const CODEX_SAMENVATTING = /^\s*<!--\s*codex-pull-request-review-summary\s*-->\s*<!--\s*codex-review-state:v1\s+(\{[\s\S]*?\})\s*-->/;
const map = (p) => String(p).replace(/\/[^/]*$/, '');
const IS_TEST = /(\.test\.[cm]?[jt]sx?$|\.spec\.[cm]?[jt]sx?$|(^|\/)(tests?|e2e[^/]*)\/)/;

/**
 * Leest de `codex-review-state` uit de samenvatting van de Codex-bot. Reacties van iemand anders (ook van Bas'
 * account, waarmee Claude werkt) tellen niet. Codex werkt precies één samenvatting bij; staat de statusregel in meer dan
 * één bot-reactie, of niet aan het begin van de samenvatting (bijvoorbeeld in een antwoord dat Codex op verzoek gaf),
 * dan is de stand onleesbaar (= Bas).
 * @returns {{code_review?: object, security_review?: object} | {onleesbaar: true} | null}
 */
export function codexStaat(reacties) {
  const vanCodex = (reacties ?? []).filter(
    (r) => r?.user?.login === CODEX_BOT && r?.user?.type === 'Bot' && typeof r.body === 'string' && CODEX_STAAT.test(r.body),
  );
  if (vanCodex.length === 0) return null;
  if (vanCodex.length > 1) return { onleesbaar: true };
  const treffer = vanCodex[0].body.match(CODEX_SAMENVATTING);
  if (!treffer) return { onleesbaar: true };
  try {
    const staat = JSON.parse(treffer[1]);
    return staat && typeof staat === 'object' ? staat : { onleesbaar: true };
  } catch {
    return { onleesbaar: true };
  }
}

/**
 * Alleen de toegevoegde regels uit een unified diff. Binnen een hunk (na een @@-regel) telt elke regel die met "+"
 * begint, ook "+++teller" (de toegevoegde regel "++teller"). Alleen vóór de eerste hunk wordt een "+++ "-kop overgeslagen.
 */
export function toegevoegdeRegels(patch) {
  let inHunk = false;
  const uit = [];
  for (const r of String(patch ?? '').split('\n')) {
    if (r.startsWith('@@')) inHunk = true;
    else if (r.startsWith('+') && (inHunk || !r.startsWith('+++ '))) uit.push(r.slice(1));
  }
  return uit.join('\n');
}

/** Indeling van één bestand: { soort: 'documentatie' | 'test' | 'functioneel', bas?: reden }. */
export function deelIn(bestand) {
  const pad = bestand.filename;
  const paden = [pad, bestand.previous_filename].filter(Boolean);
  for (const p of paden) {
    const regel = ALTIJD_BAS.find((r) => r.patroon.test(p));
    if (regel) return { soort: 'bas', bas: `${p}: ${regel.reden}` };
  }
  for (const p of paden) {
    if (!TOEGESTAAN.some((r) => r.patroon.test(p))) {
      return { soort: 'bas', bas: `${p}: valt buiten de paden die automatisch gemerged mogen worden` };
    }
  }
  const soort = TOEGESTAAN.find((r) => r.patroon.test(pad)).soort;
  if (soort !== 'documentatie') {
    for (const p of paden) {
      if (GEVOELIGE_PADWOORDEN.test(p)) {
        return { soort: 'bas', bas: `${p}: gevoelig onderwerp (beveiliging, privacy, accounts, meldingen of omgeving)` };
      }
    }
  }
  if (soort === 'test' && bestand.status === 'removed') {
    return { soort: 'bas', bas: `${pad}: een testbestand wordt verwijderd` };
  }
  if (bestand.previous_filename && IS_TEST.test(bestand.previous_filename) && !IS_TEST.test(pad)) {
    return { soort: 'bas', bas: `${bestand.previous_filename}: een testbestand wordt hernoemd tot geen-test` };
  }
  // Een test naar een andere map verplaatsen kan hem buiten de testselectie zetten (bijvoorbeeld van app/tests naar
  // app/src): dan draait hij niet meer, terwijl de CI groen blijft.
  if (bestand.previous_filename && IS_TEST.test(bestand.previous_filename) && map(bestand.previous_filename) !== map(pad)) {
    return { soort: 'bas', bas: `${bestand.previous_filename}: een testbestand wordt naar een andere map verplaatst` };
  }
  if (soort === 'functioneel') {
    // De inhoud: de padregels zijn een benadering. Zonder patch (binair of te groot) is niet te zien wat er verandert.
    if (typeof bestand.patch !== 'string') return { soort: 'bas', bas: `${pad}: de wijziging is niet te lezen (geen patch)` };
    const treffer = toegevoegdeRegels(bestand.patch).match(GEVOELIGE_INHOUD);
    if (treffer) return { soort: 'bas', bas: `${pad}: gevoelige code in de wijziging ("${treffer[0]}")` };
  }
  return { soort };
}

function verplichteChecks(bestanden) {
  const nodig = new Set();
  for (const regel of VERPLICHTE_CHECKS) {
    if (regel.altijd || bestanden.some((b) => regel.patroon.test(b.filename) || (b.previous_filename && regel.patroon.test(b.previous_filename)))) {
      nodig.add(regel.check);
    }
  }
  return [...nodig];
}

/**
 * @param {object} g
 * @param {object} g.pr          de PR zoals de REST-API hem geeft (number, title, draft, state, base, head, labels, mergeable, mergeable_state)
 * @param {string} g.repo        "eigenaar/naam" van deze repository
 * @param {object[]} g.bestanden de gewijzigde bestanden (filename, status, additions, deletions, previous_filename)
 * @param {boolean} g.bestandenVolledig false als de lijst is afgekapt (meer dan 3000 bestanden)
 * @param {boolean} g.reactiesVolledig  true alleen als alle issue-reacties gelezen zijn
 * @param {boolean} g.reviewsVolledig   true alleen als alle reviews gelezen zijn
 * @param {object[]} g.checkRuns check-runs op de laatste commit (name, status, conclusion, app.slug)
 * @param {object[]} g.statussen gecombineerde commit-statussen op de laatste commit (context, state)
 * @param {object[]} g.reacties  issue-reacties op de PR
 * @param {object[]} g.reviews   reviews op de PR (user, state, commit_id)
 * @param {number|null} g.onopgelosteDraden aantal open reviewdraden (null = onbekend)
 * @param {number|null} g.achterOpBasis    aantal commits van de basis die niet in de PR zitten (null = onbekend)
 * @param {object} g.staging     { uitrol: 'success' | 'failure' | 'bezig' | 'onbekend' } van de huidige basistak
 * @param {object} [g.vandaag]   { merges, functioneleRegels } van de automatische merges in de laatste 24 uur
 */
export function beoordeel(g) {
  const redenen = [];
  const bas = (code, tekst) => redenen.push({ soort: 'bas', code, tekst });
  const wacht = (code, tekst) => redenen.push({ soort: 'wachten', code, tekst });
  const pr = g.pr;
  const kop = pr?.head?.sha;

  // 1. Doel en herkomst: alleen staging, alleen vanuit deze repository, alleen een open, niet-concept PR.
  if (pr?.state !== 'open') wacht('niet-open', 'De PR is niet open.');
  if (pr?.base?.ref !== BASISTAK) bas('basistak', `De basistak is ${pr?.base?.ref ?? 'onbekend'}; automatisch mergen kan alleen naar ${BASISTAK}.`);
  if (pr?.head?.repo?.full_name !== g.repo) bas('vork', 'De wijziging komt niet uit deze repository (vork of onbekende herkomst).');
  if (pr?.draft) wacht('concept', 'De PR is nog een concept (draft).');

  // 2. Expliciete signalen voor Bas.
  const labels = (pr?.labels ?? []).map((l) => String(l.name ?? l).toLowerCase());
  for (const l of labels.filter((l) => LABELS_BAS.includes(l))) bas('label', `Label "${l}": altijd Bas.`);
  if (TITELWOORDEN_BAS.test(pr?.title ?? '')) bas('titel', `De titel noemt een onderwerp dat altijd naar Bas gaat ("${(pr.title.match(TITELWOORDEN_BAS) ?? [])[0]}").`);

  // 3. De bestanden: alleen toegestane paden, niets gevoeligs, niet te groot.
  const bestanden = g.bestanden ?? [];
  if (!g.bestandenVolledig) bas('bestanden-onvolledig', 'De lijst met gewijzigde bestanden is niet volledig te lezen.');
  if (g.reactiesVolledig !== true) bas('reacties-onvolledig', 'De reacties op de PR zijn niet volledig te lezen.');
  if (g.reviewsVolledig !== true) bas('reviews-onvolledig', 'De reviews op de PR zijn niet volledig te lezen.');
  if (bestanden.length === 0) bas('geen-bestanden', 'Geen gewijzigde bestanden gevonden; dat is onverwacht.');
  let functioneleRegels = 0;
  let functioneleBestanden = 0;
  const soorten = new Set();
  for (const b of bestanden) {
    const indeling = deelIn(b);
    if (indeling.bas) bas('pad', indeling.bas);
    else soorten.add(indeling.soort);
    if (indeling.soort === 'functioneel') {
      functioneleBestanden += 1;
      functioneleRegels += (b.additions ?? 0) + (b.deletions ?? 0);
    }
  }
  if (functioneleRegels > GRENZEN.functioneleRegels) bas('groot', `Grote functionele wijziging: ${functioneleRegels} regels (grens ${GRENZEN.functioneleRegels}).`);
  if (functioneleBestanden > GRENZEN.functioneleBestanden) bas('groot', `Grote functionele wijziging: ${functioneleBestanden} bestanden (grens ${GRENZEN.functioneleBestanden}).`);
  if (bestanden.length > GRENZEN.bestandenTotaal) bas('groot', `Veel bestanden: ${bestanden.length} (grens ${GRENZEN.bestandenTotaal}).`);

  // 4. Codex: een onafhankelijke review van precies de laatste commit, geslaagd en zonder open bevindingen.
  const codex = codexStaat(g.reacties);
  if (!codex) wacht('codex-ontbreekt', 'Er is nog geen Codex-review (vraag er een met "@codex review").');
  else if (codex.onleesbaar) bas('codex-onleesbaar', 'De Codex-reviewstatus is niet te lezen.');
  else {
    const cr = codex.code_review ?? {};
    if (cr.commit_sha !== kop) wacht('codex-oud', `De Codex-review hoort bij ${String(cr.commit_sha ?? 'geen commit').slice(0, 7)}, niet bij de laatste commit ${String(kop).slice(0, 7)}.`);
    else if (cr.status !== 'completed') wacht('codex-bezig', `De Codex-review van de laatste commit is nog niet klaar (${cr.status ?? 'onbekend'}).`);
    else if (cr.has_any_findings !== false || cr.has_unresolved_findings !== false) {
      wacht('codex-bevindingen', 'Codex heeft bevindingen op de laatste commit; verwerk ze en vraag een nieuwe review.');
    }
    // De beveiligingsreview: niet gedraaid (alles null) is in orde; anders moet die bij de laatste commit horen en klaar zijn.
    const sr = codex.security_review ?? {};
    const srGedraaid = sr.status != null || sr.commit_sha != null || sr.has_any_findings != null;
    if (sr.has_any_findings === true || sr.has_unresolved_findings === true) bas('codex-beveiliging', 'De beveiligingsreview van Codex heeft bevindingen.');
    else if (srGedraaid && (sr.commit_sha !== kop || sr.status !== 'completed' || sr.has_any_findings !== false)) {
      wacht('codex-beveiliging-bezig', 'De beveiligingsreview van Codex hoort niet bij de laatste commit of is nog niet klaar.');
    }
  }

  // 5. Reviews en gesprekken: geen gevraagde wijzigingen en geen open draden.
  const laatsteReview = new Map();
  for (const r of g.reviews ?? []) if (r?.user?.login && r.state !== 'COMMENTED') laatsteReview.set(r.user.login, r.state);
  for (const [wie, staat] of laatsteReview) if (staat === 'CHANGES_REQUESTED') wacht('wijzigingen-gevraagd', `${wie} vraagt om wijzigingen.`);
  if (g.onopgelosteDraden == null) bas('draden-onbekend', 'Niet te lezen of alle reviewdraden zijn afgehandeld.');
  else if (g.onopgelosteDraden > 0) wacht('open-draden', `${g.onopgelosteDraden} reviewdraad/-draden nog niet afgehandeld.`);

  // 6. CI: alle checks op de laatste commit geslaagd, en de verplichte checks voor deze paden aanwezig én geslaagd.
  const runs = g.checkRuns ?? [];
  const nodig = verplichteChecks(bestanden);
  for (const naam of nodig) {
    // Alleen een run van GitHub Actions telt: een andere app kan een check met dezelfde naam aanmaken.
    const bijNaam = runs.filter((r) => r.name === naam && r.app?.slug === CI_APP);
    if (bijNaam.length === 0) wacht('check-ontbreekt', `Verplichte check "${naam}" (GitHub Actions) ontbreekt op de laatste commit.`);
    else if (bijNaam.some((r) => r.status === 'completed' && !VERPLICHT_GESLAAGD.has(r.conclusion))) {
      wacht('check-niet-gedraaid', `Verplichte check "${naam}" is niet geslaagd (ook "overgeslagen" telt niet).`);
    }
  }
  for (const r of runs) {
    if (r.status !== 'completed') wacht('check-bezig', `Check "${r.name}" loopt nog.`);
    else if (!GESLAAGD.has(r.conclusion)) wacht('check-rood', `Check "${r.name}": ${r.conclusion}.`);
  }
  for (const s of g.statussen ?? []) {
    if (s.state === 'pending') wacht('status-bezig', `Status "${s.context}" loopt nog.`);
    else if (s.state !== 'success') wacht('status-rood', `Status "${s.context}": ${s.state}.`);
  }

  // 7. Mergebaar: geen conflicten, en bijgewerkt met de basis (anders is de CI op een oude basis gedraaid).
  if (pr?.mergeable === false || pr?.mergeable_state === 'dirty') wacht('conflict', 'Er is een mergeconflict.');
  else if (pr?.mergeable == null) wacht('mergebaar-onbekend', 'GitHub berekent nog of de PR mergebaar is.');
  if (g.achterOpBasis == null) wacht('basis-onbekend', 'Niet te lezen of de PR bij is met de basis.');
  else if (g.achterOpBasis > 0) wacht('achter', `De PR loopt ${g.achterOpBasis} commit(s) achter op ${BASISTAK}; werk de branch bij (CI en Codex opnieuw).`);

  // 8. De vorige staginguitrol: niet stapelen op een mislukte of lopende uitrol.
  const uitrol = g.staging?.uitrol ?? 'onbekend';
  if (uitrol === 'failure') bas('staging-mislukt', 'De laatste staginguitrol (Cloudflare Pages) is mislukt; eerst herstellen.');
  else if (uitrol === 'bezig') wacht('staging-bezig', 'De vorige staginguitrol loopt nog.');
  else if (uitrol !== 'success') bas('staging-onbekend', 'De stand van de laatste staginguitrol is niet te lezen.');

  // 9. Plafond per 24 uur: veel kleine PR's samen zijn ook een grote wijziging.
  const dag = g.vandaag ?? { merges: 0, functioneleRegels: 0 };
  if (dag.onleesbaar) bas('historie-onleesbaar', 'De historie van automatische merges (logboek of Git) is niet betrouwbaar te lezen; het plafond is niet te controleren.');
  else if (dag.merges >= PLAFOND_PER_DAG.merges) bas('plafond', `Al ${dag.merges} automatische merges in 24 uur (plafond ${PLAFOND_PER_DAG.merges}).`);
  else if (dag.functioneleRegels + functioneleRegels > PLAFOND_PER_DAG.functioneleRegels) {
    bas('plafond', `Samen met eerdere automatische merges meer dan ${PLAFOND_PER_DAG.functioneleRegels} functionele regels in 24 uur.`);
  }

  const besluit = redenen.some((r) => r.soort === 'bas') ? 'bas' : redenen.length > 0 ? 'wachten' : 'mergen';
  return {
    besluit,
    redenen,
    samenvatting: {
      nummer: pr?.number,
      titel: pr?.title,
      kop,
      soorten: [...soorten].sort(),
      functioneleRegels,
      functioneleBestanden,
      verplichteChecks: nodig,
      // Elke merge naar de basistak start een Cloudflare Pages-uitrol van staging (gemeten op #76–#83).
      staginguitrol: true,
    },
  };
}

/**
 * Stand van de laatste staginguitrol uit de check-runs van de kop van de basistak.
 * Alleen de check-run van de Cloudflare-app telt.
 */
export function stagingUitrol(checkRunsBasis) {
  const cf = (checkRunsBasis ?? []).filter((r) => r?.app?.slug === CLOUDFLARE_APP);
  if (cf.length === 0) return 'onbekend';
  if (cf.some((r) => r.status !== 'completed')) return 'bezig';
  if (cf.every((r) => r.conclusion === 'success')) return 'success';
  return 'failure';
}
