import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startRound, statusOf } from '../src/model.js';
import { addPoint } from '../src/points.js';
import { emptyState, validateImported } from '../src/store.js';
import { assignGroup, defectText, groupTester, mergeInto, partFor, testers } from '../src/team.js';

const testCase = (id, group) => ({ id, title: `Case ${id}`, steps: 'Do it', expected: 'It works', group, criteria: '', priority: '', tester: '' });
const session = () => {
  const s = { ...emptyState(), cases: [testCase('A', 'One'), testCase('B', 'One'), testCase('C', 'Two')] };
  assignGroup(s, 'One', ' Dana ');
  assignGroup(s, 'Two', 'Robin');
  return s;
};
const at = (n) => `2027-01-04T09:0${n}:00.000Z`;
// What really happens: the file is written, sent and read again.
const send = (part) => validateImported(JSON.parse(JSON.stringify(part)));

test('assigning groups and cutting a part for one tester', () => {
  const s = session();
  addPoint(s, { caseId: 'C', phase: 'review', type: 'question', text: 'For Robin' });
  assert.deepEqual(testers(s), [{ name: 'Dana', count: 2 }, { name: 'Robin', count: 1 }]);
  assert.equal(groupTester(s, 'One'), 'Dana');
  const part = partFor(s, 'Dana');
  assert.deepEqual([part.cases.map((c) => c.id), part.points.length, part.tester], [['A', 'B'], 0, 'Dana']);
});

test('merging two parts, twice, gives every result once', () => {
  const s = session();
  const dana = send(partFor(s, 'Dana'));
  const robin = send(partFor(s, 'Robin'));
  dana.results.A = { status: 'passed', round: 1, by: 'Dana', at: at(1) };
  robin.results.C = { status: 'failed', round: 1, by: 'Robin', at: at(2) };
  addPoint(dana, { caseId: 'A', phase: 'test', type: 'request', text: 'Dark mode' });
  addPoint(robin, { caseId: 'C', phase: 'test', type: 'question', text: 'Who approves?' });
  assert.deepEqual([mergeInto(s, send(dana)).updated, mergeInto(s, send(robin)).updated], [1, 1]);
  const again = mergeInto(s, send(dana));
  assert.deepEqual([again.updated, again.points], [0, 0]);
  assert.deepEqual(['A', 'B', 'C'].map((id) => statusOf(s, id)), ['passed', 'not-run', 'failed']);
  assert.deepEqual(s.points.map((p) => p.id), ['P-1', 'P-2']);
});

test('the newer result wins, also when only the details were completed later', () => {
  const s = session();
  s.results.A = { status: 'failed', round: 1, at: at(3), changed: at(3) };
  const file = send(partFor(s, 'Dana'));
  file.results.A = { ...file.results.A, severity: 'minor', changed: at(5) };
  mergeInto(s, file);
  assert.equal(s.results.A.severity, 'minor');
  const old = send(partFor(s, 'Dana'));
  old.results.A = { status: 'passed', round: 1, at: at(1) };
  mergeInto(s, old);
  assert.equal(s.results.A.status, 'failed');
});

test('a late file from round 1 does not undo the start of round 2', () => {
  const s = session();
  s.results.A = { status: 'failed', round: 1, at: at(1) };
  const late = send(partFor(s, 'Dana'));
  startRound(s);
  mergeInto(s, late);
  assert.equal(statusOf(s, 'A'), 'not-run');
  assert.equal(s.round, 2);
});

test('a file from another project with the same ids is refused', () => {
  const s = session();
  const other = { ...emptyState(), cases: [{ ...testCase('A', 'One'), title: 'Something else' }], results: { A: { status: 'passed', at: at(9) } } };
  const sum = mergeInto(s, send(other));
  assert.deepEqual([sum.matched, sum.unknown, statusOf(s, 'A')], [0, 1, 'not-run']);
});

test('bug report text', () => {
  const s = session();
  s.session.build = '1.0.0';
  s.results.A = { status: 'failed', severity: 'major', actual: 'Error 500', by: 'Dana', round: 1 };
  assert.equal(
    defectText(s, s.cases[0]),
    '[A] Case A\n\nSteps:\nDo it\n\nExpected result:\nIt works\n\nActual result:\nError 500\n\nStatus: Failed\nSeverity: major\nBuild: 1.0.0\nRound: 1\nTester: Dana',
  );
});

test('import turns odd case fields into text and refuses cases without a title', () => {
  const ok = validateImported({ cases: [{ id: 'A', title: 'x', group: 5 }], results: {} });
  assert.deepEqual([ok.cases[0].group, ok.cases[0].tester], ['', '']);
  assert.throws(() => validateImported({ cases: [{ id: 'A' }], results: {} }));
});
