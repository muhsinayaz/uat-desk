import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessMapping, parseTable, toCases, toCsv } from '../src/csv.js';
import { SAMPLE_TSV } from '../src/sample.js';

test('pasted Excel rows: tabs, quoted multi-line cells', () => {
  const text = 'Id\tTitle\tSteps\tExpected result\nTC-1\tSign in\t"1. Open\n2. Sign in"\tHome page\n';
  const { rows, delimiter } = parseTable(text);
  assert.equal(delimiter, '\t');
  assert.equal(rows.length, 2);
  assert.equal(rows[1][2], '1. Open\n2. Sign in');
});

test('semicolon CSV with BOM and Turkish headers', () => {
  const text = '﻿No;Senaryo;Adımlar;Beklenen sonuç;Modül\nT1;Giriş;Aç;Ana sayfa;Oturum\n';
  const { rows } = parseTable(text);
  const mapping = guessMapping(rows[0]);
  const { cases } = toCases(rows, mapping);
  assert.deepEqual(cases[0], { id: 'T1', title: 'Giriş', steps: 'Aç', expected: 'Ana sayfa', group: 'Oturum', criteria: '', priority: '', tester: '' });
});

test('missing ids are numbered, duplicates renamed, empty titles skipped', () => {
  const { rows } = parseTable('Id,Title\n,First\nA,Second\nA,Third\nB,\n');
  const { cases, warnings } = toCases(rows, guessMapping(rows[0]));
  assert.deepEqual(cases.map((c) => c.id), ['TC-001', 'A', 'A-2']);
  assert.equal(warnings.length, 1);
});

test('no title header: first unmapped column is used', () => {
  const { rows } = parseTable('Id,Something\n1,Do a thing\n');
  assert.equal(toCases(rows, guessMapping(rows[0])).cases[0].title, 'Do a thing');
});

test('sample cases parse completely', () => {
  const { rows } = parseTable(SAMPLE_TSV);
  const { cases, warnings } = toCases(rows, guessMapping(rows[0]));
  assert.equal(cases.length, 12);
  assert.equal(warnings.length, 0);
  assert.ok(cases[0].steps.includes('\n'));
  assert.equal(cases[0].criteria, 'TR-01, TR-05');
});

test('CSV export round-trips through the parser', () => {
  const rows = [['Id', 'Note'], ['1', 'has, comma'], ['2', 'has "quote"\nand line']];
  for (const d of [',', ';']) {
    const csv = toCsv(rows, d);
    assert.ok(csv.startsWith('﻿'));
    assert.deepEqual(parseTable(csv).rows, rows);
  }
});
