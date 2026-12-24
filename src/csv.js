// CSV and tab-separated text, as exported from Excel, Jira or a test management tool, or pasted from a sheet.
import { t } from './i18n.js';

/** Excel on Turkish Windows often saves CSV as Windows-1254, so fall back to it when the bytes are not UTF-8. */
export function decode(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1254').decode(buffer);
  }
}

/** Parse RFC 4180 text. The delimiter (tab, semicolon or comma) is detected from the first line. */
export function parseTable(text) {
  const content = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = ['\t', ';', ','].reduce((best, d) => (count(firstLine, d) > count(firstLine, best) ? d : best), ',');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (quoted) {
      if (c === '"' && content[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return { rows, delimiter };
}

function count(text, ch) {
  return text.split(ch).length - 1;
}

/** Fields a test case can have, with the header names that map to each. Turkish names are included. */
export const FIELDS = [
  { key: 'id', label: 'Id', names: ['id', 'test id', 'case id', 'test case id', 'tc id', 'key', 'no', 'kod', 'test no'] },
  { key: 'title', label: 'Title', names: ['title', 'test case', 'test case name', 'scenario', 'name', 'summary', 'senaryo', 'baslik', 'başlık', 'test adi', 'test adı'] },
  { key: 'steps', label: 'Steps', names: ['steps', 'test steps', 'procedure', 'action', 'actions', 'adimlar', 'adımlar', 'test adimlari', 'test adımları'] },
  { key: 'expected', label: 'Expected result', names: ['expected', 'expected result', 'expected results', 'beklenen', 'beklenen sonuc', 'beklenen sonuç'] },
  { key: 'group', label: 'Group', names: ['group', 'feature', 'module', 'area', 'epic', 'story', 'user story', 'section', 'modul', 'modül', 'grup', 'ozellik', 'özellik'] },
  { key: 'criteria', label: 'Criteria', names: ['criteria', 'acceptance criteria', 'requirement', 'requirements', 'ac', 'kriter', 'kabul kriteri', 'gereksinim'] },
  { key: 'priority', label: 'Priority', names: ['priority', 'severity', 'oncelik', 'öncelik'] },
  { key: 'tester', label: 'Tester', names: ['tester', 'assignee', 'assigned to', 'owner', 'test eden', 'sorumlu'] },
];

/** Guess which column holds which field. Returns { fieldKey: columnIndex }, -1 when not found. */
export function guessMapping(header) {
  const normalized = header.map((h) => h.trim().toLowerCase());
  const mapping = {};
  const used = new Set();
  for (const field of FIELDS) {
    const index = normalized.findIndex((h, i) => !used.has(i) && field.names.includes(h));
    mapping[field.key] = index;
    if (index >= 0) used.add(index);
  }
  // A sheet with no recognisable title column: use the first unmapped column so the import still works.
  if (mapping.title < 0) mapping.title = normalized.findIndex((_, i) => !used.has(i));
  return mapping;
}

/** Turn table rows into test cases using a mapping. Rows without a title are skipped; missing ids are numbered. */
export function toCases(rows, mapping, hasHeader = true) {
  const body = hasHeader ? rows.slice(1) : rows;
  const cases = [];
  const seen = new Set();
  const warnings = [];
  body.forEach((row, i) => {
    const get = (key) => (mapping[key] >= 0 ? String(row[mapping[key]] ?? '').trim() : '');
    const title = get('title');
    if (!title) return;
    let id = get('id') || `TC-${String(cases.length + 1).padStart(3, '0')}`;
    if (seen.has(id)) {
      warnings.push(t('Row {row}: id {id} appears twice; the second one was renamed.', { row: i + (hasHeader ? 2 : 1), id }));
      let n = 2;
      while (seen.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    seen.add(id);
    cases.push({
      id,
      title,
      steps: get('steps'),
      expected: get('expected'),
      group: get('group'),
      criteria: get('criteria'),
      priority: get('priority'),
      tester: get('tester'),
    });
  });
  return { cases, warnings };
}

/** Write rows as CSV that Excel opens correctly: UTF-8 with BOM, quoted where needed. */
export function toCsv(rows, delimiter = ',') {
  const quote = (value) => {
    let s = value == null ? '' : String(value);
    // Excel runs text that starts like a formula. An apostrophe in front keeps it text; plain numbers stay numbers.
    if (/^\s*[=+\-@]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
    return /["\r\n]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(quote).join(delimiter)).join('\r\n') + '\r\n';
}
