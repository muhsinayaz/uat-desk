import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suggestDecision } from '../src/model.js';
import { addPoint, byPerson, isOverdue, pointSummary, pointsText, reviewStatus } from '../src/points.js';
import { emptyState, validateImported } from '../src/store.js';

const session = () => ({ ...emptyState(), cases: [{ id: 'A', title: 'Manager approves' }, { id: 'B', title: 'Reject' }] });

test('an open question takes a case out of agreed, a new request does not', () => {
  const s = session();
  s.review = { A: 'agreed', B: 'agreed' };
  const p = addPoint(s, { caseId: 'A', phase: 'review', type: 'question', text: 'Who approves when Sam is away?' });
  addPoint(s, { caseId: 'B', phase: 'review', type: 'request', text: 'Add a chart' });
  assert.equal(reviewStatus(s, 'A'), 'open');
  assert.equal(reviewStatus(s, 'B'), 'agreed');
  p.done = true;
  // The answer may change the case, so it has to be agreed again.
  assert.equal(reviewStatus(s, 'A'), 'pending');
});

test('point ids are never reused after a delete in the middle', () => {
  const s = session();
  for (const text of ['1', '2', '3']) addPoint(s, { phase: 'test', type: 'request', text });
  s.points.splice(1, 1);
  assert.equal(addPoint(s, { phase: 'test', type: 'request', text: '4' }).id, 'P-4');
});

test('open questions and missing requirements turn Go into Go with conditions', () => {
  const s = session();
  s.results = { A: { status: 'passed' }, B: { status: 'passed' } };
  addPoint(s, { phase: 'test', type: 'request', text: 'Nice to have' });
  assert.equal(suggestDecision(s).decision, 'go');
  const p = addPoint(s, { caseId: 'A', phase: 'test', type: 'requirement', text: 'Deputy approver' });
  assert.equal(suggestDecision(s).decision, 'go-with-conditions');
  assert.equal(suggestDecision(s).reason, '1 question or missing requirement is still open.');
  p.done = true;
  assert.equal(suggestDecision(s).decision, 'go');
});

test('summary, grouping and the text to send', () => {
  const s = session();
  addPoint(s, { caseId: 'A', phase: 'review', type: 'question', text: 'Limit?', askTo: 'Finance', due: '2027-01-08' });
  addPoint(s, { phase: 'test', type: 'requirement', text: 'Audit log' });
  const sum = pointSummary(s);
  assert.deepEqual([sum.total, sum.open, sum.beforeTest, sum.byType.requirement], [2, 2, 1, 1]);
  assert.deepEqual(byPerson(s.points).map((g) => g.person), ['', 'Finance']);
  assert.equal(pointsText(s), 'Nobody assigned yet\n- Missing requirement: Audit log\n\nFinance\n- Question: Limit? (A Manager approves, by 2027-01-08)');
  assert.equal(isOverdue(s.points[0], '2027-01-08'), false);
  assert.equal(isOverdue(s.points[0], '2027-01-09'), true);
});

test('import: older files open, broken points are refused', () => {
  const old = validateImported({ cases: [], results: {} });
  assert.deepEqual([old.points, old.review], [[], {}]);
  assert.throws(() => validateImported({ cases: [], results: {}, points: [{ id: '"><img>', type: 'question' }] }));
  assert.throws(() => validateImported({ cases: [], results: {}, points: [{ id: 'P-1', type: 'x' }] }));
  assert.equal(validateImported({ cases: [], results: {}, points: [{ id: 'P-1', type: 'question', text: 5 }] }).points[0].text, '');
});
