// Automatisch mergen: een kleine GitHub-client (REST en GraphQL) met een in te pluggen fetch, zodat de tests zonder
// netwerk kunnen draaien. Geen afhankelijkheden.

export function maakClient({ token, repo, api = 'https://api.github.com', fetch: f = globalThis.fetch }) {
  if (!token) throw new Error('Geen GITHUB_TOKEN.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error(`Ongeldige repository: ${repo}`);
  const kop = {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'thuisplanner-automatisch-mergen',
  };

  async function verzoek(methode, pad, body) {
    const url = pad.startsWith('http') ? pad : `${api}${pad}`;
    const antwoord = await f(url, {
      method: methode,
      headers: body ? { ...kop, 'content-type': 'application/json' } : kop,
      body: body ? JSON.stringify(body) : undefined,
    });
    const tekst = await antwoord.text();
    let data = null;
    try {
      data = tekst ? JSON.parse(tekst) : null;
    } catch {
      data = tekst;
    }
    if (!antwoord.ok) {
      const fout = new Error(`${methode} ${pad}: HTTP ${antwoord.status} ${data?.message ?? ''}`.trim());
      fout.status = antwoord.status;
      throw fout;
    }
    return { data, link: antwoord.headers.get('link') };
  }

  /** Alle pagina's van een lijst (per_page 100), tot `max` items. `sleutel` voor antwoorden als { check_runs: [...] }. */
  async function alles(pad, { sleutel, max = 3000 } = {}) {
    const items = [];
    let volgende = `${pad}${pad.includes('?') ? '&' : '?'}per_page=100`;
    while (volgende && items.length < max) {
      const { data, link } = await verzoek('GET', volgende);
      items.push(...(sleutel ? data[sleutel] : data));
      volgende = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
    }
    return { items: items.slice(0, max), volledig: !volgende && items.length <= max };
  }

  const r = `/repos/${repo}`;
  return {
    repo,
    get: async (pad) => (await verzoek('GET', pad.startsWith('/') ? pad : `${r}/${pad}`)).data,
    post: async (pad, body) => (await verzoek('POST', `${r}/${pad}`, body)).data,
    patch: async (pad, body) => (await verzoek('PATCH', `${r}/${pad}`, body)).data,
    put: async (pad, body) => (await verzoek('PUT', `${r}/${pad}`, body)).data,
    alles: (pad, opties) => alles(`${r}/${pad}`, opties),
    graphql: async (query, variables) => {
      const { data } = await verzoek('POST', `${api}/graphql`, { query, variables });
      if (data?.errors?.length) throw new Error(`GraphQL: ${data.errors.map((e) => e.message).join('; ')}`);
      return data.data;
    },
  };
}

const DRADEN = `query($eigenaar: String!, $naam: String!, $nummer: Int!) {
  repository(owner: $eigenaar, name: $naam) {
    pullRequest(number: $nummer) {
      reviewThreads(first: 100) { totalCount pageInfo { hasNextPage } nodes { isResolved isOutdated } }
    }
  }
}`;

/** Aantal open reviewdraden, of null als dat niet volledig te lezen is. Ook verouderde, open draden tellen mee. */
export async function openDraden(client, nummer) {
  const [eigenaar, naam] = client.repo.split('/');
  try {
    const d = await client.graphql(DRADEN, { eigenaar, naam, nummer });
    const t = d?.repository?.pullRequest?.reviewThreads;
    if (!t || t.pageInfo?.hasNextPage) return null;
    return t.nodes.filter((n) => !n.isResolved).length;
  } catch {
    return null;
  }
}
