import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byGroup, openDefects, resultRows, suggestDecision, summarize } from '../src/model.js';

const state = (results) => ({
  cases: [
    { id: 'A', title: 'a', group: 'G1' },
    { id: 'B', title: 'b', group: 'G1' },
    { id: 'C', title: 'c', group: '' },
    { id: 'D', title: 'd', group: 'G2' },
  ],
  results,
});

test('summary counts and rates', () => {
  const s = summarize(state({ A: { status: 'passed' }, B: { status: 'failed' }, C: { status: 'skipped' } }));
  assert.equal(s.executed, 3);
  assert.equal(s.executedPercent, 75);
  assert.equal(s.passRate, 50);
  assert.equal(s.counts['not-run'], 1);
});

test('groups keep their order and collect ungrouped cases', () => {
  const groups = byGroup(state({}));
  assert.deepEqual(groups.map((g) => g.group), ['G1', 'Ungrouped', 'G2']);
});

test('defects are sorted by severity', () => {
  const d = openDefects(state({ A: { status: 'failed', severity: 'minor' }, B: { status: 'blocked', severity: 'critical' }, C: { status: 'failed' } }));
  assert.deepEqual(d.map((x) => x.case.id), ['B', 'A', 'C']);
});

test('decision suggestion', () => {
  const all = (status, extra = {}) => ({ A: { status }, B: { status }, C: { status }, D: { status, ...extra } });
  assert.equal(suggestDecision(state(all('passed'))).decision, 'go');
  assert.equal(suggestDecision(state({ A: { status: 'passed' } })).decision, 'no-go');
  assert.equal(suggestDecision(state({ ...all('passed'), D: { status: 'failed', severity: 'minor' } })).decision, 'go-with-conditions');
  assert.equal(suggestDecision(state({ ...all('passed'), D: { status: 'failed', severity: 'critical' } })).decision, 'no-go');
  assert.equal(suggestDecision({ cases: [], results: {} }).decision, null);
});

test('result rows for export', () => {
  const rows = resultRows(state({ A: { status: 'failed', severity: 'major', defect: 'BUG-1', actual: 'Error 500' } }));
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[1].slice(4, 8), ['Failed', 'Error 500', 'major', 'BUG-1']);
  assert.equal(rows[2][4], 'Not run');
});
