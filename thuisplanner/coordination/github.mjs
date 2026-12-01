import { validateConfig } from './core.mjs';

// Only GET, fixed API host, no credentials in URLs, no raw response bodies in errors.
export function githubClient({ token = process.env.GH_TOKEN, fetchImpl = fetch } = {}) {
  let remaining = 500;
  async function get(endpoint) {
    if (!endpoint.startsWith('/repos/BasHoogstra/Thuisplanner/')) throw Error('Repository buiten scope');
    if (--remaining < 0) throw Error('Aanvraaglimiet van deze ronde bereikt');
    const r = await fetchImpl('https://api.github.com' + endpoint, { method: 'GET', redirect: 'error',
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw Error('GitHub HTTP ' + r.status);
    return r.json();
  }
  async function pages(endpoint, key) {
    const all = [];
    for (let page = 1; page <= 50; page++) {
      const response = await get(endpoint + (endpoint.includes('?') ? '&' : '?') + 'per_page=100&page=' + page);
      const items = key ? response[key] : response;
      if (!Array.isArray(items)) throw Error('Onvolledig GitHub-antwoord');
      all.push(...items);
      if (items.length < 100) return all;
    }
    throw Error('Paginagrens bereikt; geen onvolledig groen resultaat');
  }
  return { get, pages };
}
export async function collect(config, client = githubClient()) {
  validateConfig(config);
  const base = '/repos/' + config.repository;
  const snapshots = {};
  for (const t of config.tasks) {
    const pr = await client.get(base + '/pulls/' + t.pr);
    const head = pr.head?.sha;
    if (!/^[a-f0-9]{40}$/.test(head)) throw Error('Geen geldige PR-commit');
    const results = await Promise.allSettled([
      client.pages(base + '/issues/' + t.pr + '/comments'),
      client.pages(base + '/pulls/' + t.pr + '/comments'),
      client.pages(base + '/actions/runs?head_sha=' + head, 'workflow_runs')
    ]);
    if (results.some(r => r.status === 'rejected')) throw Error('Onvolledige GitHub-ronde; vorige stand blijft bewaard');
    const again = await client.get(base + '/pulls/' + t.pr);
    if (again.head?.sha !== head || again.state !== pr.state || again.merged !== pr.merged || again.draft !== pr.draft) throw Error('PR veranderde tijdens ophalen; herhaal de ronde');
    snapshots[t.id] = { pr, comments: results[0].value, reviewComments: results[1].value, runs: results[2].value };
  }
  return snapshots;
}
