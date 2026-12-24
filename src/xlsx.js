// Reads the text of an .xlsx file with what the browser already has: a zip directory, deflate and an XML parser.
// Enough for a sheet of test cases. Formulas give their last saved value; dates stay Excel serial numbers.
import { guessMapping } from './csv.js';

const LIMIT = 50 * 1024 * 1024;

export function isZip(buffer) {
  const b = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;
}

/** The old .xls format starts with this signature. */
export function isOldExcel(buffer) {
  const b = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
}

/** Rows of the visible sheet whose header looks most like test cases. */
export async function readXlsx(buffer) {
  const file = openZip(buffer);
  const rels = new Map(elements(await file('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const shared = elements(await file('xl/sharedStrings.xml', true), 'si').map(textOf);
  let best = { rows: [], score: -1 };
  for (const sheet of elements(await file('xl/workbook.xml'), 'sheet')) {
    if (['hidden', 'veryHidden'].includes(sheet.getAttribute('state'))) continue;
    const id = [...sheet.attributes].find((a) => a.localName === 'id' && a.name !== 'id')?.value;
    const target = rels.get(id);
    if (!target) continue;
    const doc = await file(target.startsWith('/') ? target.slice(1) : `xl/${target}`, true);
    const rows = readSheet(doc, shared);
    if (!rows.length) continue;
    const found = Object.values(guessMapping(rows[0])).filter((i) => i >= 0).length;
    if (found > best.score) best = { rows, score: found };
  }
  return best.rows;
}

function readSheet(doc, shared) {
  const rows = [];
  for (const row of elements(doc, 'row')) {
    const cells = [];
    for (const c of elements(row, 'c')) {
      const ref = c.getAttribute('r');
      const index = ref ? columnIndex(ref) : cells.length;
      if (index > 200) continue;
      const type = c.getAttribute('t');
      const value = elements(c, 'v')[0]?.textContent ?? '';
      cells[index] = type === 's' ? (shared[Number(value)] ?? '') : type === 'inlineStr' ? textOf(c) : value;
    }
    const line = Array.from(cells, (v) => v ?? '');
    if (line.some((v) => v.trim())) rows.push(line);
  }
  // Every row gets the width of the widest one, so the column list covers all of them.
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(width - r.length).fill('')]);
}

function columnIndex(ref) {
  let n = 0;
  for (const ch of ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? 'A') n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function elements(node, name) {
  return node ? [...node.getElementsByTagNameNS('*', name)] : [];
}

/** Text of a cell. Formatted text comes in pieces; phonetic hints (rPh) are not part of it. */
function textOf(node) {
  return elements(node, 't').filter((el) => el.parentNode.localName !== 'rPh').map((el) => el.textContent).join('');
}

function openZip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const entries = new Map();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: view.getUint32(at + 42, true) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async (name, optional = false) => {
    const entry = entries.get(name);
    if (!entry) {
      if (optional) return null;
      throw new Error(`missing ${name}`);
    }
    const from = entry.start + 30 + view.getUint16(entry.start + 26, true) + view.getUint16(entry.start + 28, true);
    const packed = new Uint8Array(buffer, from, entry.size);
    const text = entry.method === 0 ? new TextDecoder().decode(packed) : await inflate(packed);
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error(`cannot read ${name}`);
    return doc;
  };
}

/** Unpack with an upper limit, so a small file cannot fill the memory. */
async function inflate(packed) {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > LIMIT) throw new Error('file too large');
    text += decoder.decode(value, { stream: true });
  }
}
