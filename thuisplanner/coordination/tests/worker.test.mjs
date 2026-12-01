import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workOnce, checkBilling } from '../claude-worker.mjs';
import { reconcile, emptyState } from '../core.mjs';
import { transact, readState } from '../store.mjs';

const head = 'a'.repeat(40), now = Date.parse('2026-11-30T14:00:00Z');
const config = { version: 1, repository: 'BasHoogstra/Thuisplanner', tasks: [{ id: 'task', owner: 'claude', pr: 123, paths: ['app/'], requiredWorkflows: ['app'] }] };
const pr = { number: 123, head: { sha: head, ref: 'claude/test' }, state: 'open', html_url: 'https://github.com/BasHoogstra/Thuisplanner/pull/123' };
const raw = { task: { pr, comments: [], reviewComments: [], runs: [{ id: 1, name: 'app', head_sha: head, status: 'completed', conclusion: 'failure' }] } };
const adapter = { version: 1, provider: 'claude-subscription', enabled: true, extraUsageDisabledConfirmed: true, executable: process.execPath };
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-worker-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await transact(dir, () => ({ state: reconcile(emptyState(), config, raw, now) })); return dir;
}
test('paid-provider environment and disabled adapter fail before any process', () => {
  assert.throws(() => checkBilling({ ...adapter, enabled: false }, {}));
  assert.throws(() => checkBilling(adapter, { ANTHROPIC_API_KEY: 'secret' }));
});
test('missing subscription login never invokes model or claims work', async t => {
  const dir = await setup(t); let calls = 0;
  await assert.rejects(workOnce(dir, adapter, { env: {}, now: () => now, run: async () => { calls++; return '{"loggedIn":false}'; } }));
  assert.equal(calls, 1); assert.ok(readState(dir).jobs.every(j => j.status === 'queued'));
});
test('automatic handoff gives no tools; stores proposal without declaring app fixed', async t => {
  const dir = await setup(t); let calls = 0;
  const result = await workOnce(dir, adapter, { env: {}, now: () => now,
    client: { get: async () => pr, pages: async () => [] },
    run: async (exe, args, prompt) => {
      calls++;
      if (calls === 1) return JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max' });
      assert.equal(args[args.indexOf('--tools') + 1], ''); assert.ok(args.includes('--safe-mode')); assert.ok(args.includes('--restricted'));
      assert.equal(JSON.parse(prompt).packet.head, head);
      return JSON.stringify({ result: 'Onderzoek de eerste falende stap; log ontbreekt.', session_id: 'fake-session' });
    } });
  assert.equal(result.status, 'proposal_saved'); assert.equal(calls, 2);
  const s = readState(dir); assert.equal(s.jobs.find(j => j.agent === 'claude').result.outcome, 'proposal');
  assert.equal(s.tasks[0].phase, 'tests_failed');
});
test('failed or ambiguous agent call is quarantined, not automatically retried', async t => {
  const dir = await setup(t); let calls = 0;
  await assert.rejects(workOnce(dir, adapter, { env: {}, now: () => now, client: { get: async () => pr, pages: async () => [] }, run: async () => {
    if (++calls === 1) return JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max' });
    throw Error('timeout');
  } }));
  assert.equal(readState(dir).jobs.find(j => j.agent === 'claude').status, 'interrupted');
  assert.equal(calls, 2);
});
