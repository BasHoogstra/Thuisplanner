import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, emptyState, codexReview, ciStatus, reconcile, claim, updateJob, recover, board, handoff } from '../core.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), now = Date.parse('2026-11-30T14:00:00Z');
const task = { id: 'example', pr: 100, owner: 'claude', paths: ['thuisplanner/app/src/'], requiredWorkflows: ['app', 'db'] };
const config = { version: 1, repository: 'BasHoogstra/Thuisplanner', tasks: [task] };
const comment = (head = A, findings = false) => ({ user: { login: 'chatgpt-codex-connector[bot]' }, html_url: 'https://github.com/example', updated_at: '2026-11-30',
  body: '<!-- codex-review-state:v1 ' + JSON.stringify({ code_review: { commit_sha: head, status: 'completed', has_unresolved_findings: findings } }) + ' -->' });
const run = (name = 'app', conclusion = 'success', id = 1) => ({ id, name, head_sha: A, status: 'completed', conclusion, run_attempt: 1, html_url: 'https://github.com/run/' + id });
const raw = () => ({ pr: { number: 100, head: { sha: A, ref: 'claude/test' }, state: 'open', draft: false, merged: false, html_url: 'https://github.com/pr/100' }, comments: [comment()], reviewComments: [], runs: [run(), run('db')] });
const state = (r = raw()) => reconcile(emptyState(), config, { example: r }, now);

test('review and CI must prove the same exact commit; never infer deployed', () => {
  const s = state(); assert.equal(s.tasks[0].phase, 'reviewed'); assert.equal(s.tasks[0].deployment, 'unknown');
  const r = raw(); r.comments = [comment(B)]; r.runs[0].head_sha = B;
  const t = state(r).tasks[0]; assert.equal(t.review.status, 'stale'); assert.equal(t.ci.status, 'unknown');
});
test('a forged summary or malformed marker cannot attest review', () => {
  const forged = comment(); forged.user.login = 'attacker';
  assert.equal(codexReview([forged], A).status, 'unknown');
  const broken = comment(); broken.body = '<!-- codex-review-state:v1 {broken} -->';
  assert.equal(codexReview([broken], A).status, 'stale');
});
test('missing workflows, skipped, cancelled, neutral and no configured checks are not passed', () => {
  for (const conclusion of ['skipped', 'cancelled', 'neutral', null]) assert.notEqual(ciStatus([run('app', conclusion)], ['app'], A, 100).status, 'passed');
  assert.equal(ciStatus([], ['app'], A, 100).status, 'unknown');
  assert.equal(ciStatus([], [], A, 100).status, 'not_configured');
});
test('latest rerun supersedes failure; new workflow run supersedes old success', () => {
  assert.equal(ciStatus([run('app', 'success', 1), run('app', 'failure', 2)], ['app'], A, 100).status, 'failed');
  const first = run('app', 'failure'); const retry = { ...first, conclusion: 'success', run_attempt: 2 };
  assert.equal(ciStatus([first, retry], ['app'], A, 100).status, 'passed');
});
test('replayed snapshots do not duplicate feedback; results survive restart', () => {
  const r = raw(); r.comments = [comment(A, true)];
  let s = state(r); assert.equal(s.jobs.length, 1);
  const job = claim(s, 'claude', now);
  updateJob(s, job.id, job.token, 'checkpoint', { next: 'test uitvoeren' }, now);
  s = JSON.parse(JSON.stringify(s));
  updateJob(s, job.id, job.token, 'finish', { outcome: 'proposal', summary: 'fix voorgesteld' }, now);
  s = reconcile(s, config, { example: r }, now + 1000);
  assert.equal(s.jobs.length, 1); assert.equal(s.jobs[0].status, 'completed');
  assert.equal(s.tasks[0].phase, 'changes_requested'); // A proposal does not resolve the actual review.
});
test('new push invalidates claims and leaves old worker quarantined', () => {
  const r = raw(); r.comments = [comment(A, true)];
  let s = state(r); const j = claim(s, 'claude', now);
  r.pr.head.sha = B;
  s = reconcile(s, config, { example: r }, now + 1000);
  assert.equal(s.jobs.find(x => x.id === j.id).status, 'interrupted');
  assert.throws(() => updateJob(s, j.id, j.token, 'finish', {}, now + 1000));
  assert.equal(claim(s, 'codex', now + 1000), null);
  recover(s, j.id, true);
  assert.equal(s.jobs.find(x => x.id === j.id).status, 'superseded');
  assert.ok(claim(s, 'codex', now + 1000));
});
test('lease expiry does not automatically start a second worker', () => {
  const r = raw(); r.runs = [run('app', 'failure'), run('db')];
  let s = state(r); const j = claim(s, 'claude', now);
  s = reconcile(s, config, { example: r }, now + 16 * 60_000);
  assert.equal(claim(s, 'claude', now + 16 * 60_000), null);
  assert.throws(() => recover(s, j.id, false));
  recover(s, j.id, true);
  const resumed = claim(s, 'claude', now + 16 * 60_000);
  assert.notEqual(resumed.token, j.token);
  assert.throws(() => updateJob(s, j.id, j.token, 'finish', {}, now + 16 * 60_000));
});
test('overlapping paths serialize work but unrelated tasks keep progressing', () => {
  const r = raw(); r.runs[0].conclusion = 'failure';
  const c = { ...config, tasks: [task, { ...task, id: 'overlap', pr: 101, paths: ['thuisplanner/app/src/file.ts'] },
    { ...task, id: 'independent', pr: 102, paths: ['docs/independent.md'] }] };
  const s = reconcile(emptyState(), c, { example: r, overlap: { ...r, pr: { ...r.pr, number: 101 } }, independent: { ...r, pr: { ...r.pr, number: 102 } } }, now);
  assert.equal(claim(s, 'claude', now).taskId, 'example');
  assert.equal(claim(s, 'claude', now).taskId, 'independent');
  assert.equal(claim(s, 'claude', now), null);
});
test('dependencies wait for observed merge, not a claimed successful result', () => {
  const r = raw(); r.runs[0].conclusion = 'failure';
  const c = { ...config, tasks: [task, { ...task, id: 'dependent', pr: 101, dependsOn: ['example'], paths: ['docs/new.md'] }] };
  let s = reconcile(emptyState(), c, { example: raw(), dependent: { ...r, pr: { ...r.pr, number: 101 } } }, now);
  assert.equal(claim(s, 'claude', now), null);
  const merged = raw(); merged.pr.merged = true; merged.pr.state = 'closed';
  s = reconcile(s, c, { example: merged, dependent: { ...r, pr: { ...r.pr, number: 101 } } }, now);
  assert.equal(claim(s, 'claude', now).taskId, 'dependent');
});
test('error and old observations block claims; exported board contains no claim token', () => {
  const r = raw(); r.runs[0].conclusion = 'failure';
  const s = state(r); const j = claim(s, 'claude', now);
  assert.ok(!JSON.stringify(board(s, now)).includes(j.token));
  assert.deepEqual(handoff(j).constraints, { merge: false, deploy: false, database: false, paidApi: false });
  assert.throws(() => claim(s, 'gemini', now + 11 * 60_000));
  s.error = 'offline'; assert.equal(board(s, now).stale, true); assert.throws(() => claim(s, 'claude', now));
});
test('successful recheck cancels old queued failure and review trigger jobs', () => {
  const r = raw(); r.comments = []; r.runs[0].conclusion = 'failure';
  let s = state(r); assert.equal(s.jobs.length, 2);
  s = reconcile(s, config, { example: raw() }, now + 1);
  assert.ok(s.jobs.every(j => j.status === 'superseded'));
});
test('configuration rejects scope escapes, cycles and other repositories', () => {
  assert.throws(() => validateConfig({ ...config, repository: 'other/repo' }));
  assert.throws(() => validateConfig({ ...config, tasks: [{ ...task, paths: ['../outside'] }] }));
  assert.throws(() => validateConfig({ ...config, tasks: [{ ...task, dependsOn: ['example'] }] }));
  assert.throws(() => validateConfig({ ...config, tasks: [{ ...task, paths: ['app/./src'] }] }));
});
test('a new failing CI attempt replaces the old queued diagnosis', () => {
  const r = raw(); r.runs[0].conclusion = 'failure';
  let s = state(r); r.runs[0].run_attempt = 2;
  s = reconcile(s, config, { example: r }, now + 1);
  assert.equal(s.jobs.filter(j => j.status === 'queued').length, 1);
  assert.equal(s.jobs.filter(j => j.status === 'superseded').length, 1);
});
test('a reported blocker stays visibly blocked and can resume deliberately', () => {
  const r = raw(); r.runs[0].conclusion = 'failure'; const s = state(r);
  const j = claim(s, 'claude', now);
  updateJob(s, j.id, j.token, 'finish', { outcome: 'blocked', summary: 'Log ontbreekt', evidence: [] }, now);
  assert.equal(s.jobs[0].status, 'blocked');
  recover(s, j.id, true); assert.ok(claim(s, 'claude', now));
});
test('merged is distinct from deployed and no work is queued on closed PRs', () => {
  const r = raw(); r.pr.merged = true; r.pr.state = 'closed'; r.comments = []; r.runs = [];
  const s = state(r); assert.equal(s.tasks[0].phase, 'merged'); assert.equal(s.tasks[0].deployment, 'unknown'); assert.equal(s.jobs.length, 0);
});
