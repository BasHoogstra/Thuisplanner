// Automatisch mergen: de regels (docs/automatisch-mergen.md).
//
// Uitgangspunt: alleen wat aantoonbaar laag risico heeft, gaat automatisch. Al het andere gaat naar Bas. Daarom een
// LIJST VAN TOEGESTANE PADEN (alles wat er niet op staat is een uitzondering) plus een lijst van gevoelige woorden die
// ook binnen toegestane paden een uitzondering maken. Bij twijfel: Bas.
//
// Wijzigingen aan dit bestand (of aan .github/) worden zelf nooit automatisch gemerged.

/** De enige basistak waarnaar automatisch gemerged mag worden. Een merge daarheen is een staginguitrol (Cloudflare Pages). */
export const BASISTAK = 'thuisplanner-staging';

/** De bot van Codex. Alleen reacties van precies dit account (type Bot) tellen als Codex-review. */
export const CODEX_BOT = 'chatgpt-codex-connector[bot]';

/** De GitHub-app die de CI-checks levert. */
export const CI_APP = 'github-actions';

/** De GitHub-app van Cloudflare Pages (check-run op de mergecommit van de basistak). */
export const CLOUDFLARE_APP = 'cloudflare-workers-and-pages';

/** Grenzen voor "grote functionele wijziging" (alleen functionele bestanden; documentatie en tests tellen niet mee). */
export const GRENZEN = {
  functioneleRegels: 300, // toegevoegd + verwijderd
  functioneleBestanden: 12,
  bestandenTotaal: 40,
};

/**
 * Paden die automatisch gemerged mogen worden (mits er niets gevoeligs in staat). Een pad dat hier niet onder valt,
 * maakt van de PR een uitzondering voor Bas.
 */
export const TOEGESTAAN = [
  { patroon: /^docs\/.+\.(md|png|jpe?g|svg|webp)$/, soort: 'documentatie' },
  { patroon: /^CHANGELOG\.md$/, soort: 'documentatie' },
  { patroon: /^tools\/regiebord\/(regiebord\.html|README\.md)$/, soort: 'functioneel' },
  { patroon: /^tools\/regiebord\/test\//, soort: 'test' },
  // Ook *.test.ts onder src is functioneel: de testselectie (vite.config.ts) draait alleen tests/**, en een module
  // onder src kan door de app geïmporteerd worden (Codex-review, 3 december 2026).
  { patroon: /^thuisplanner\/app\/src\//, soort: 'functioneel' },
  { patroon: /^thuisplanner\/app\/(tests|e2e|e2e-[a-z]+)\//, soort: 'test' },
  { patroon: /^thuisplanner\/sync\//, soort: 'functioneel' },
  { patroon: /^thuisplanner\/coordination\/tests\//, soort: 'test' },
  { patroon: /^thuisplanner\/coordination\//, soort: 'functioneel' },
  { patroon: /^thuisplanner\/((app|sync|coordination)\/)?[^/]+\.md$/, soort: 'documentatie' },
];

/**
 * Altijd een uitzondering, ook als het pad verder toegestaan zou zijn. Volgorde: de eerste treffer geeft de reden.
 * Deze lijst is bewust ruim ("bij twijfel altijd Bas").
 */
export const ALTIJD_BAS = [
  { patroon: /^\.github\//, reden: 'GitHub-workflows of -instellingen (ook de merge-automatisering zelf)' },
  { patroon: /^tools\/automerge\//, reden: 'de merge-automatisering zelf' },
  { patroon: /(^|\/)supabase\//, reden: 'databasewijziging (migraties, functies, RLS of databasetests)' },
  { patroon: /\.sql$/i, reden: 'databasewijziging (SQL)' },
  { patroon: /^(PRODUCT_PRINCIPLES\.md|docs\/productkompas-beslissingen\.md|docs\/roadmap\.md)$/, reden: 'productkompas of roadmap' },
  { patroon: /(^|\/)(AGENTS|CLAUDE|SECURITY|GEMINI)\.md$/i, reden: 'instructies voor agents of beveiligingsbeleid (ook genest: die sturen de Codex-review)' },
  { patroon: /(^|\/)\.(claude|codex|cursor|agents)\//i, reden: 'agentinstellingen' },
  {
    patroon: /^docs\/(automatisch-mergen|dataformaat-v1|fase\d[^/]*|thuisplanner-uitrolblokkade|thuisplanner-migratievolgorde|claude-nachtwerk-protocol)\.(md|json)$/,
    reden: 'bindende documentatie voor agents of uitrol',
  },
  { patroon: /(^|\/)\.npmrc$/, reden: 'leveringsketen (npm-instellingen)' },
  // Bekende gevoelige bestanden waarvan de naam niets verraadt (onafhankelijke review, 2 december 2026).
  {
    patroon: /^thuisplanner\/app\/src\/(lib\/lokaal\/|pwa\/|main\.tsx$|App\.tsx$|lib\/context\.tsx$|components\/(Captcha|HuishoudenBeheer)\.tsx$)/,
    reden: 'inloggen, sessie, opstarten, service worker of leden',
  },
  { patroon: /^thuisplanner\/sync\/thuisplanner-sync\./, reden: 'de databaseclient (Supabase)' },
  { patroon: /^thuisplanner\/coordination\/(claude-worker|github|cli)\.mjs$/, reden: 'rechten van agents of tokens' },
  { patroon: /(^|\/)package(-lock)?\.json$/, reden: 'afhankelijkheden of scripts (leveringsketen)' },
  { patroon: /(^|\/)(vite|vitest|playwright)[^/]*\.config\.[cm]?[jt]s$/, reden: 'build- of testconfiguratie' },
  { patroon: /^thuisplanner\/app\/(public|scripts)\//, reden: 'uitrolbestanden (headers, service worker, buildcontroles)' },
  { patroon: /(^|\/)omgevingen\.json$/, reden: 'toegestane omgevingen' },
  { patroon: /(^|\/)(\.env[^/]*|wrangler\.[a-z]+|_headers|_redirects)$/, reden: 'uitrol- of omgevingsinstellingen' },
];

/**
 * Gevoelige onderwerpen in een pad (hoofdletterongevoelig). Raakt een PR zo'n bestand, dan beslist Bas: beveiliging,
 * privacy, accounts, meldingen en de omgevingskeuze vallen nooit onder automatisch mergen.
 */
export const GEVOELIGE_PADWOORDEN =
  /(auth|inlog|login|logout|uitlog|sessie|session|privacy|priv[eé]|beveilig|security|secret|geheim|token|crypt|wachtwoord|password|toegang|access|rechten|permission|(^|[/_.-])rls|polic|csp|turnstile|uitnodig|invite|account|leden|member|push|melding|notif|service-?worker|(^|\/)sw\.|omgeving|environment|supabase|export|import|verwijder|delete|diagnose|analytics|telemetr)/i;

/**
 * Gevoelige code in de TOEGEVOEGDE regels van een functioneel bestand (de patch). Een treffer, of een functioneel
 * bestand zonder patch (binair of te groot), gaat naar Bas: de padregels alleen zijn een benadering.
 */
export const GEVOELIGE_INHOUD =
  /(supabase|\bauth\.|\.rpc\(|\.from\(\s*['"`]|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|dangerouslySetInnerHTML|\beval\(|new Function|import\.meta\.env|process\.env|serviceWorker|turnstile|--restricted|--safe-mode|child_process|\bspawn\(|\bexec(File|Sync)?\(|token|secret|password|wachtwoord|e-?mail)/i;

/** Plafond: hoeveel automatische merges per 24 uur. Daarna gaat de rest naar Bas (opknippen in kleine PR's helpt niet). */
export const PLAFOND_PER_DAG = { merges: 3, functioneleRegels: 600 };

/** Labels die altijd naar Bas gaan. */
export const LABELS_BAS = ['niet-automatisch', 'database', 'beveiliging', 'security', 'privacy', 'uitrol', 'productie', 'akkoord-bas'];

/** Woorden in de PR-titel die altijd naar Bas gaan. */
export const TITELWOORDEN_BAS = /(migratie|database|beveilig|security|privacy|\brls\b|uitrol|productie|bèta|beta|geheim|secret)/i;

/**
 * Verplichte CI-controles per pad. Dit volgt de pad-filters van de workflows in .github/workflows; een check die bij
 * de gewijzigde paden hoort, moet op de laatste commit bestaan én geslaagd zijn (een ontbrekende check is geen groen).
 */
export const VERPLICHTE_CHECKS = [
  { check: 'migraties-online', altijd: true },
  { check: 'app', patroon: /^thuisplanner\/(app|sync)\// },
  { check: 'database', patroon: /^(thuisplanner\/|tests\/thuisplanner\.test\.js$)/ },
  { check: 'supabase-integratie', patroon: /^(thuisplanner\/|tests\/thuisplanner\.test\.js$)/ },
  { check: 'supabase-tegenproeven', patroon: /^(thuisplanner\/|tests\/thuisplanner\.test\.js$)/ },
  { check: 'bord', patroon: /^tools\/regiebord\// },
  { check: 'coordination', patroon: /^thuisplanner\/coordination\// },
];

/** Conclusies van een check-run die als geslaagd tellen. Al het andere (ook "cancelled", "timed_out", "action_required") niet. */
export const GESLAAGD = new Set(['success', 'neutral', 'skipped']);

/** Een verplichte check telt alleen met precies "success" (een overgeslagen verplichte check is niet getest). */
export const VERPLICHT_GESLAAGD = new Set(['success']);
