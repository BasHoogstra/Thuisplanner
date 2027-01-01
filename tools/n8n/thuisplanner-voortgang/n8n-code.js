// --- Einde kern. Hieronder het n8n-deel van de Code-node (Run Once for All Items). ---
// Alleen lezen: GET-verzoeken op de openbare GitHub-API, zonder token. De cache staat in de static data van de
// workflow (alleen bij gepubliceerde workflows en echte triggers bewaard); zonder cache klopt de uitkomst ook.
const INSTELLING = { repo: 'BasHoogstra/Thuisplanner', project: 'thuisplanner', logboekIssue: 95 };
const staat = $getWorkflowStaticData('global');
const helpers = this.helpers;
const haal = async (pad) => {
  const r = await helpers.httpRequest({
    method: 'GET',
    url: 'https://api.github.com' + pad,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'n8n-voortgang', 'X-GitHub-Api-Version': '2022-11-28' },
    json: true,
    returnFullResponse: true,
    ignoreHttpStatusErrors: true,
    timeout: 20000,
  });
  return { status: r.statusCode, headers: r.headers || {}, body: r.body };
};
const uitkomst = await verzamel({
  repo: INSTELLING.repo,
  project: INSTELLING.project,
  logboekIssue: INSTELLING.logboekIssue,
  haal,
  cache: staat.cache || {},
  nu: new Date().toISOString(),
  runId: String($execution.id),
});
staat.cache = uitkomst.cache;
return [{ json: uitkomst.overzicht }];
