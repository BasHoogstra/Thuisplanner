import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { emptyState } from './core.mjs';

export function atomicJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  try { fs.renameSync(tmp, file); } catch (e) { fs.unlinkSync(tmp); throw e; }
}
export function readState(dir) {
  const file = path.join(dir, 'state.json');
  if (!fs.existsSync(file)) return emptyState();
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (s.version !== 1 || !Number.isSafeInteger(s.revision) || !Array.isArray(s.tasks) || !Array.isArray(s.jobs)) throw Error('Statusbestand ongeldig; herstel expliciet, nooit stil resetten');
  return s;
}
export async function transact(dir, fn) {
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, 'writer.lock');
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); }
  catch (e) { if (e.code === 'EEXIST') throw Error('Coördinator bezet; bestaand slot wordt niet automatisch gestolen'); throw e; }
  try {
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, host: os.hostname(), at: new Date().toISOString() })); fs.fsyncSync(fd);
    const old = readState(dir);
    const result = await fn(old);
    const state = result?.state ?? old;
    state.revision = old.revision + 1;
    atomicJson(path.join(dir, 'state.json'), state);
    return result?.value;
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
}
