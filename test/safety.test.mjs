// Cases from an outside code review: each one lost data or gave a wrong decision before it was fixed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCsv } from '../src/csv.js';
import { canUndoRound, checkSignature, markSigned, record, replaceCases, rounds, setResult, startRound, statusOf, suggestDecision } from '../src/model.js';
import { addPoint, editPoint, removePoint } from '../src/points.js';
import { emptyState, validateImported } from '../src/store.js';
import { mergeInto } from '../src/team.js';

const testCase = (id, title = id) => ({ id, title, steps: '', expected: '', group: '', criteria: '', priority: '', tester: '' });
const session = (...ids) => ({ ...emptyState(), cases: ids.map((id) => testCase(id)) });
const copy = (s) => validateImported(JSON.parse(JSON.stringify(s)));
// Changes in one millisecond would look equally old.
const later = () => new Promise((resolve) => setTimeout(resolve, 3));

test('importing a corrected sheet keeps the results of unchanged cases and names what would go', () => {
  const s = session('A', 'B', 'C');
  s.cases[0].tester = 'Dana';
  setResult(s, 'A', 'passed');
  setResult(s, 'B', 'failed');
  const { lost, next } = replaceCases(s, [testCase('A'), testCase('B', 'B corrected')]);
  assert.equal(lost.length, 1);
  assert.deepEqual(Object.keys(next.results), ['A']);
  assert.equal(next.cases[0].tester, 'Dana');
});

test('a signature does not carry over to results that changed after it', () => {
  const s = session('A');
  setResult(s, 'A', 'passed');
  Object.assign(s.signoff, { decision: 'go', name: 'Robin', date: '2027-01-04', conditions: 'None' });
  markSigned(s);
  checkSignature(s);
  assert.equal(s.signoff.decision, 'go');
  setResult(s, 'A', 'failed');
  checkSignature(s);
  assert.deepEqual([s.signoff.decision, s.signoff.name, s.signoff.date, s.signoff.conditions], ['', '', '', 'None']);
  assert.deepEqual(s.signoff.previous, { decision: 'go', name: 'Robin', date: '2027-01-04' });
});

test('a round 1 file changed after round 2 started does not count as a retest', async () => {
  const lead = session('A');
  setResult(lead, 'A', 'failed');
  const tester = copy(lead);
  startRound(lead);
  await later();
  setResult(tester, 'A', 'passed');
  const sum = mergeInto(lead, copy(tester));
  assert.deepEqual([statusOf(lead, 'A'), sum.updated, sum.older], ['not-run', 0, 1]);
  assert.equal(suggestDecision(lead).decision, 'no-go');
});

test('clearing a result travels with the file, in both directions', async () => {
  const lead = session('A');
  setResult(lead, 'A', 'passed');
  const tester = copy(lead);
  const old = copy(lead);
  await later();
  setResult(tester, 'A', undefined);
  mergeInto(lead, copy(tester));
  assert.equal(statusOf(lead, 'A'), 'not-run');
  mergeInto(lead, old);
  assert.equal(statusOf(lead, 'A'), 'not-run');
});

test('testing a passed case again in round 2 keeps its round 1 result', () => {
  const s = session('A', 'B');
  setResult(s, 'A', 'passed');
  setResult(s, 'B', 'failed');
  startRound(s);
  setResult(s, 'A', 'passed');
  assert.deepEqual(rounds(s).map((r) => r.total), [2, 1]);
});

test('a round with only a note in it cannot be undone', () => {
  const s = session('A');
  setResult(s, 'A', 'failed');
  startRound(s);
  assert.equal(canUndoRound(s), true);
  record(s, 'A', { actual: 'Still broken on the phone' });
  assert.equal(canUndoRound(s), false);
});

test('points: reopening and corrections arrive, deleted ones do not come back', async () => {
  const lead = session('A');
  setResult(lead, 'A', 'passed');
  const p = addPoint(lead, { caseId: 'A', phase: 'test', type: 'question', text: 'Who signs?' });
  editPoint(lead, p.id, { done: true, answer: 'HR' });
  const tester = copy(lead);
  await later();
  editPoint(tester, 'P-1', { done: false, answer: 'Finance' });
  mergeInto(lead, copy(tester));
  assert.deepEqual([lead.points[0].done, lead.points[0].answer, suggestDecision(lead).decision], [false, 'Finance', 'go-with-conditions']);
  removePoint(lead, 'P-1');
  mergeInto(lead, copy(tester));
  assert.equal(lead.points.length, 0);
});

test('a point of a skipped case is not attached to another case with the same id', () => {
  const lead = session('A', 'B');
  const other = { ...lead, points: [], cases: [testCase('A'), testCase('B', 'Something else')] };
  addPoint(other, { caseId: 'B', phase: 'test', type: 'question', text: '?' });
  assert.deepEqual([mergeInto(lead, copy(other)).unknown, lead.points.length], [1, 0]);
});

test('an edited file cannot weaken the decision, break the page or bring markup', () => {
  const s = { cases: [testCase('A')], results: { A: { status: 'failed', severity: 'Critical', round: '<img src=x>' } } };
  assert.equal(suggestDecision(copy(s)).reason, '1 critical defect is open.');
  assert.equal(copy(s).results.A.round, 1);
  s.results.A.severity = 'huge';
  assert.equal(suggestDecision(copy(s)).decision, 'no-go');
  const odd = validateImported({ cases: [testCase('A')], results: { A: null }, session: 'x', signoff: null, tester: 5 });
  assert.deepEqual([odd.session.name, odd.signoff.decision, odd.tester, odd.results], ['', '', '', {}]);
});

test('CSV: text that looks like a formula stays text', () => {
  const csv = toCsv([['=1+1', '- not saved', '@x', '-5', 'a=b', ' +1']]);
  assert.equal(csv.trim(), "'=1+1,'- not saved,'@x,-5,a=b,' +1");
});

test('a pass from another release does not count, even with the same id and title', () => {
  const first = session('A');
  setResult(first, 'A', 'passed');
  const second = session('A');
  assert.deepEqual([mergeInto(second, copy(first)).matched, statusOf(second, 'A')], [0, 'not-run']);
  // Same session, but the expected result was changed after the file was sent.
  const changed = { ...copy(first), results: {} };
  changed.cases[0].expected = 'A second factor is asked';
  assert.deepEqual([mergeInto(changed, copy(first)).unknown, statusOf(changed, 'A')], [1, 'not-run']);
});

test('a cleared result stays cleared when the files arrive in the wrong order', async () => {
  const lead = session('A');
  const tester = copy(lead);
  setResult(tester, 'A', 'passed');
  const first = copy(tester);
  await later();
  setResult(tester, 'A', undefined);
  mergeInto(lead, copy(tester));
  mergeInto(lead, first);
  assert.equal(statusOf(lead, 'A'), 'not-run');
});

test('a deleted point leaves no text behind in the files', () => {
  const s = session('A');
  addPoint(s, { caseId: 'A', phase: 'review', type: 'question', text: 'Private remark' });
  removePoint(s, 'P-1');
  assert.ok(!JSON.stringify(s).includes('Private remark'));
});
