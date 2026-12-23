import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode } from '../src/csv.js';
import { suggestDecision } from '../src/model.js';
import { validateImported } from '../src/store.js';

const state = (...results) => ({
  cases: results.map((_, i) => ({ id: `T-${i}`, title: 't' })),
  results: Object.fromEntries(results.map((r, i) => [`T-${i}`, r])),
});

test('decision: skipped cases never give a plain Go', () => {
  assert.equal(suggestDecision(state({ status: 'skipped' }, { status: 'skipped' })).decision, 'go-with-conditions');
  assert.equal(suggestDecision(state({ status: 'passed' })).decision, 'go');
});

test('decision: a failed case without a severity is a No-go', () => {
  assert.equal(suggestDecision(state({ status: 'failed' })).decision, 'no-go');
  assert.equal(suggestDecision(state({ status: 'failed', severity: 'minor' })).decision, 'go-with-conditions');
});

test('csv: a Windows-1254 file from Turkish Excel is read correctly', () => {
  assert.equal(decode(new Uint8Array([0x42, 0x61, 0xfe, 0x6c, 0xfd, 0x6b])), 'Başlık');
  assert.equal(decode(new TextEncoder().encode('Başlık')), 'Başlık');
});

test('import: a session file with missing results or an unknown status is refused', () => {
  assert.throws(() => validateImported({ cases: [], results: null }));
  assert.throws(() => validateImported({ cases: [], results: { a: { status: '"><img src=x>' } } }));
  assert.equal(validateImported({ cases: [], results: { a: { status: 'passed' } } }).cases.length, 0);
});
