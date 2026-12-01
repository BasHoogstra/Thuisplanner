import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { transact, readState } from '../store.mjs';
import { githubClient, collect } from '../github.mjs';
import { sync } from '../cli.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function temporary(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-coordination-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
test('exclusive transaction prevents two writers; restart keeps durable state', async t => {
  const dir = temporary(t);
  let release, entered;
  const barrier = new Promise(resolve => entered = resolve);
  const hold = new Promise(resolve => release = resolve);
  const first = transact(dir, async s => { entered(); await hold; s.tasks.push({ id: 'persisted' }); });
  await barrier;
  await assert.rejects(transact(dir, s => { s.tasks = []; }), /bezet/);
  release(); await first;
  assert.equal(readState(dir).tasks[0].id, 'persisted'); assert.equal(readState(dir).revision, 1);
  assert.ok(!fs.existsSync(path.join(dir, 'writer.lock')));
});
test('failed write callback preserves prior state and releases writer lock', async t => {
  const dir = temporary(t);
  await transact(dir, s => { s.error = 'old'; });
  await assert.rejects(transact(dir, s => { s.error = 'bad'; throw Error('crash'); }));
  assert.equal(readState(dir).error, 'old'); assert.equal(readState(dir).revision, 1);
  await transact(dir, s => { s.error = null; });
  assert.equal(readState(dir).revision, 2);
});
test('corrupt persisted state fails closed instead of dropping pending jobs', async t => {
  const dir = temporary(t); fs.writeFileSync(path.join(dir, 'state.json'), '{broken');
  await assert.rejects(transact(dir, () => {}));
  assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), '{broken');
});
test('failed collection keeps last successful evidence and records stale state', async t => {
  const dir = temporary(t);
  await transact(dir, s => { s.tasks = [{ id: 'retained' }]; s.lastSuccessAt = '2026-11-30T10:00:00Z'; });
  const outcome = await sync(dir, {}, async () => { throw Error('token=secret'); });
  assert.equal(outcome.ok, false); assert.equal(readState(dir).tasks[0].id, 'retained');
  assert.ok(!JSON.stringify(readState(dir)).includes('secret'));
});
test('GitHub reader uses only GET and paginates; rejects foreign routes', async () => {
  let calls = 0;
  const client = githubClient({ token: 'test-token', fetchImpl: async (url, opts) => {
    assert.ok(url.startsWith('https://api.github.com/repos/BasHoogstra/Thuisplanner/'));
    assert.equal(opts.method, 'GET'); assert.equal(opts.redirect, 'error');
    calls++; return { ok: true, json: async () => calls === 1 ? Array(100).fill({ id: 1 }) : [{ id: 2 }] };
  } });
  assert.equal((await client.pages('/repos/BasHoogstra/Thuisplanner/issues/74/comments')).length, 101);
  await assert.rejects(client.get('/repos/other/repo/issues'), /scope/);
});
test('HTTP failure does not expose response bodies or authentication', async () => {
  const client = githubClient({ token: 'secret', fetchImpl: async () => ({ ok: false, status: 403, text: async () => 'secret' }) });
  await assert.rejects(client.get('/repos/BasHoogstra/Thuisplanner/pulls/74'), e => e.message === 'GitHub HTTP 403');
});
test('new push while collecting rejects a mixed snapshot', async () => {
  let reads = 0;
  const c = { version: 1, repository: 'BasHoogstra/Thuisplanner', tasks: [{ id: 'a', pr: 74, owner: 'claude', paths: ['AGENTS.md'], requiredWorkflows: [] }] };
  await assert.rejects(collect(c, { get: async () => ({ head: { sha: (++reads === 1 ? 'a' : 'b').repeat(40) } }), pages: async () => [] }), /veranderde/);
});
test('a fresh CLI process reads the committed registry after restart', async t => {
  const dir = temporary(t);
  await transact(dir, s => { s.tasks = [{ id: 'restart-proof', phase: 'merged' }]; s.lastSuccessAt = new Date().toISOString(); });
  const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
  const stdout = execFileSync(process.execPath, [cli, 'status', '--state', dir], { encoding: 'utf8', windowsHide: true });
  const b = JSON.parse(stdout); assert.equal(b.tasks[0].id, 'restart-proof'); assert.equal(b.revision, 1);
});
