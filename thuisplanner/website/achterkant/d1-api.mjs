// Thuisplanner-website: D1 vanaf de eigen computer, via de officiële Cloudflare-API (alleen voor lanceringsmail-versturen.mjs).
// Waarden gaan altijd als parameters mee (params), nooit in de SQL-tekst. Het API-token komt alleen uit de omgeving en
// hoort alleen D1-rechten te hebben (zie docs/thuisplanner-website.md, sectie 7).
const ACCOUNT = /^[0-9a-f]{32}$/;
const DATABASE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Een D1-achtig object (prepare().bind().first()/all()/run()) dat via de API werkt. */
export function d1ViaApi({ accountId, databaseId, token, fetcher = fetch }) {
  if (!ACCOUNT.test(accountId ?? '')) throw new Error('CLOUDFLARE_ACCOUNT_ID ontbreekt of klopt niet');
  if (!DATABASE.test(databaseId ?? '')) throw new Error('D1_DATABASE_ID ontbreekt of klopt niet');
  if (!token) throw new Error('CLOUDFLARE_API_TOKEN ontbreekt');
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;
  async function vraag(sql, params) {
    const r = await fetcher(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ sql, params }) });
    const b = await r.json().catch(() => null);
    if (!r.ok || !b?.success || !Array.isArray(b.result) || !b.result[0]?.success) {
      throw new Error(`D1 gaf een fout (${r.status}): ${(b?.errors ?? []).map(e => e.message).join('; ') || 'onbekend'}`);
    }
    return b.result[0];
  }
  return {
    prepare(sql) {
      let params = [];
      return {
        bind(...a) { params = a; return this; },
        async all() { return { results: (await vraag(sql, params)).results ?? [] }; },
        async first() { return (await vraag(sql, params)).results?.[0] ?? null; },
        async run() { const x = await vraag(sql, params); return { success: true, meta: { changes: x.meta?.changes ?? 0, last_row_id: x.meta?.last_row_id } }; },
      };
    },
  };
}
