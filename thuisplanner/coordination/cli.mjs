import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateConfig, reconcile, board, claim, updateJob, recover, handoff } from './core.mjs';
import { readState, transact, atomicJson } from './store.mjs';
import { collect } from './github.mjs';

function options(args) {
  const opts = {};
  while (args.length) {
    const key = args.shift();
    if (!key.startsWith('--')) throw Error('Gebruik benoemde opties');
    if (key === '--confirm-stopped') opts.confirmStopped = true;
    else { const value = args.shift(); if (!value || value.startsWith('--')) throw Error('Optiewaarde ontbreekt'); opts[key.slice(2)] = value; }
  }
  return opts;
}
function input(file) {
  if (!file) throw Error('Geef --input op');
  if (fs.statSync(file).size > 64 * 1024) throw Error('Overdracht groter dan 64 KiB');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
export async function sync(dir, config, collector = collect, now = Date.now()) {
  return transact(dir, async old => {
    try {
      const snapshots = await collector(config);
      const state = reconcile(old, config, snapshots, now);
      return { state, value: { ok: true, tasks: state.tasks.length } };
    } catch {
      old.lastAttemptAt = new Date(now).toISOString();
      old.error = 'Ophalen mislukt of onvolledig; laatst bevestigde gegevens zijn bewaard.';
      return { value: { ok: false, message: old.error } };
    }
  });
}
export async function main(args = process.argv.slice(2)) {
  const command = args.shift();
  const o = options(args);
  if (!o.state) throw Error('Geef één centrale lokale map op met --state (niet in OneDrive of een gedeelde netwerkmap)');
  const dir = path.resolve(o.state);
  const loadConfig = () => {
    if (!o.config) throw Error('Geef --config op');
    return validateConfig(JSON.parse(fs.readFileSync(o.config, 'utf8')));
  };
  const print = value => console.log(JSON.stringify(value, null, 2));
  if (command === 'sync' || command === 'watch') {
    const config = loadConfig();
    let interval = Number(o.interval ?? 300);
    if (!Number.isFinite(interval) || interval < 60 || interval > 86400) throw Error('Interval moet 60–86400 seconden zijn');
    do {
      const outcome = await sync(dir, config);
      if (outcome.ok && o.adapter) {
        const { workOnce } = await import('./claude-worker.mjs');
        try { print(await workOnce(dir, JSON.parse(fs.readFileSync(o.adapter, 'utf8')))); }
        catch { print({ adapter: 'blocked', message: 'Geen afgeronde modeloverdracht; controleer toegang en onderbroken werk.' }); }
      }
      // board.json is a derived cache; status always derives it from the committed state.
      atomicJson(path.join(dir, 'board.json'), board(readState(dir)));
      print(outcome);
      if (command === 'sync') { if (!outcome.ok) process.exitCode = 1; break; }
      // Errors back off. No model calls or GitHub writes are made by the poller.
      await new Promise(resolve => setTimeout(resolve, (outcome.ok ? interval : Math.max(interval, 900)) * 1000));
    } while (true);
  } else if (command === 'status') print(board(readState(dir)));
  else if (command === 'claim') {
    const result = await transact(dir, state => {
      const job = claim(state, o.agent);
      return { value: job ? { token: job.token, expiresAt: job.expiresAt, packet: handoff(job) } : null };
    });
    print(result);
  } else if (command === 'packet') {
    const j = readState(dir).jobs.find(j => j.id === o.id);
    if (!j) throw Error('Onbekende overdracht');
    print(handoff(j));
  } else if (['checkpoint', 'finish'].includes(command)) {
    const value = input(o.input);
    if (command === 'finish' && (!['proposal', 'blocked', 'implemented'].includes(value.outcome) || typeof value.summary !== 'string' || !Array.isArray(value.evidence))) throw Error('Resultaat mist outcome, summary of evidence');
    await transact(dir, state => { updateJob(state, o.id, o.token, command, value); });
    print({ ok: true });
  } else if (command === 'recover') {
    await transact(dir, state => { recover(state, o.id, o.confirmStopped); });
    print({ ok: true });
  } else throw Error('Commando: sync, watch, status, claim, packet, checkpoint, finish of recover');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(() => { console.error('Opdracht niet uitgevoerd. Controleer opties, configuratie, toegang en eventuele writer.lock. Geen automatische reset.'); process.exitCode = 1; });
}
