import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canUndoRound, resultRows, retestCount, rounds, startRound, statusOf, undoRound } from '../src/model.js';
import { emptyState, validateImported } from '../src/store.js';

const session = () => ({
  ...emptyState(),
  cases: ['A', 'B', 'C'].map((id) => ({ id, title: id })),
  results: {
    A: { status: 'passed', round: 1, at: '2027-01-04T09:00:00Z' },
    B: { status: 'failed', round: 1, severity: 'major', defect: 'BUG-1', at: '2027-01-04T10:00:00Z' },
    // Recorded before rounds existed: counts as round 1.
    C: { status: 'blocked' },
  },
});

test('a new round clears only failed and blocked cases and keeps their history', () => {
  const s = session();
  assert.equal(retestCount(s), 2);
  startRound(s);
  assert.deepEqual(['A', 'B', 'C'].map((id) => statusOf(s, id)), ['passed', 'not-run', 'not-run']);
  assert.equal(s.results.B.history[0].defect, 'BUG-1');
  assert.equal(s.results.B.defect, undefined);
  s.results.B = { ...s.results.B, status: 'passed', round: 2 };
  assert.deepEqual(rounds(s).map((r) => [r.total, r.counts.passed, r.counts.failed, r.counts.blocked]), [[3, 1, 1, 1], [1, 1, 0, 0]]);
  assert.deepEqual(resultRows(s)[2].slice(-2), [2, 'Round 1: Failed - BUG-1']);
});

test('an empty round can be undone, one with a result cannot', () => {
  const s = session();
  const before = structuredClone(s.results.B);
  startRound(s);
  assert.equal(canUndoRound(s), true);
  undoRound(s);
  assert.equal(s.round, 1);
  assert.deepEqual({ ...s.results.B, history: undefined }, { ...before, history: undefined });
  startRound(s);
  s.results.C = { ...s.results.C, status: 'failed', round: 2 };
  assert.equal(canUndoRound(s), false);
});

test('import checks earlier rounds too and drops anything that is not a picture', () => {
  const file = (extra) => ({ cases: [], results: { A: { status: 'passed', ...extra } } });
  assert.throws(() => validateImported(file({ history: [{ status: '<b>' }] })));
  const ok = validateImported(file({ evidence: [{ name: 'a', dataUrl: 'data:image/png;base64,AA==' }, { name: 'b', dataUrl: 'https://example.com/x.png' }, { key: 'k' }] }));
  assert.deepEqual(ok.results.A.evidence.map((e) => e.name), ['a']);
  assert.equal(validateImported({ ...file({}), round: 'x' }).round, 1);
});
