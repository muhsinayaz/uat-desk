import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';
import { FIELDS, guessMapping, parseTable, toCases } from '../src/csv.js';
import { TR, fold, pickLang, setLang, t } from '../src/i18n.js';
import { DECISION_LABEL, SEVERITIES, STATUS_LABEL, resultRows, suggestDecision } from '../src/model.js';
import { POINT_LABEL, REMINDERS, REVIEW_LABEL } from '../src/points.js';
import { SAMPLE } from '../src/sample.js';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

afterEach(() => setLang('en'));

test('every text the interface shows has a Turkish entry, and no entry is left over', async () => {
  const used = new Set([
    ...FIELDS.map((f) => f.label),
    ...Object.values(STATUS_LABEL),
    ...Object.values(DECISION_LABEL),
    ...SEVERITIES,
    ...Object.values(POINT_LABEL),
    ...Object.values(REVIEW_LABEL),
    ...REMINDERS,
    ...resultRows({ cases: [], results: {} })[0],
    'Ungrouped',
  ]);
  for (const file of ['src/app.js', 'src/csv.js', 'src/model.js', 'src/points.js', 'src/review-view.js', 'src/store.js', 'src/team.js']) {
    const code = await read(file);
    for (const [, text] of code.matchAll(/\b(?:t|part)\('([^']+)'/g)) used.add(text);
    // Singular and plural pairs: t(n > 1 ? '...' : '...')
    for (const [, many, one] of code.matchAll(/\bt\([^'?]*(?:'not-run'\])?[^'?]*\? '([^']+)' : '([^']+)'/g)) used.add(many).add(one);
  }
  for (const [, text] of (await read('index.html')).matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) used.add(text);

  assert.deepEqual([...used].filter((text) => !(text in TR)), []);
  assert.deepEqual(Object.keys(TR).filter((text) => !used.has(text) && text !== 'Your name'), []);
});

test('translations keep the placeholders', () => {
  for (const [en, tr] of Object.entries(TR)) assert.deepEqual(placeholders(tr), placeholders(en), en);
});

test('language choice: address, then saved choice, then browser', () => {
  assert.equal(pickLang({ query: 'tr', saved: 'en', browser: 'en-US' }), 'tr');
  assert.equal(pickLang({ query: null, saved: 'en', browser: 'tr-TR' }), 'en');
  assert.equal(pickLang({ query: null, saved: null, browser: 'tr-TR' }), 'tr');
  assert.equal(pickLang({ query: 'xx', saved: null, browser: 'de' }), 'en');
});

test('the suggested decision and the export follow the language', () => {
  const state = { cases: [{ id: 'A', title: 'a' }], results: { A: { status: 'failed', severity: 'critical' } } };
  setLang('tr');
  assert.equal(suggestDecision(state).reason, '1 kritik hata açık.');
  assert.deepEqual(resultRows(state)[1].slice(4, 7), ['Kaldı', '', 'kritik']);
  assert.equal(t('{n}%', { n: 8.3 }), '%8,3');
});

test('both samples import cleanly and describe the same cases', () => {
  const [en, tr] = ['en', 'tr'].map((lang) => {
    const { rows } = parseTable(SAMPLE[lang].tsv);
    const { cases, warnings } = toCases(rows, guessMapping(rows[0]));
    assert.deepEqual(warnings, []);
    return cases;
  });
  assert.equal(tr.length, 12);
  assert.deepEqual(tr.map((c) => [c.id, c.criteria]), en.map((c) => [c.id, c.criteria]));
  assert.ok(tr.every((c) => c.steps && c.expected && c.group && c.priority));
});

test('fold ignores case and Turkish letters', () => {
  assert.equal(fold('İptal IŞIK çağrı'), 'iptal isik cagri');
});
