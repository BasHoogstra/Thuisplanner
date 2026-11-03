// Testhulp: Cloudflare D1 nagebootst op een echte SQLite (node:sqlite), met het schema van de lanceringsmelding.
// Alleen voor tests en de lokale proefserver; komt nooit in een upload.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const SCHEMA = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../achterkant/schema.sql'), 'utf8');

/** D1 nagebootst op SQLite: prepare().bind().first()/run()/all(), zoals Cloudflare D1. */
export function d1(db) {
  return {
    prepare(sql) {
      let args = [];
      const st = db.prepare(sql);
      return {
        bind(...a) { args = a; return this; },
        async first() { return st.get(...args) ?? null; },
        async run() { const r = st.run(...args); return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
        async all() { return { results: st.all(...args) }; },
      };
    },
  };
}

/** Een lege database in het geheugen, met het schema. */
export function nieuweDatabase() {
  const s = new DatabaseSync(':memory:');
  s.exec(SCHEMA);
  return s;
}
