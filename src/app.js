import { FIELDS, decode, guessMapping, parseTable, toCases, toCsv } from './csv.js';
import { DECISION_LABEL, SEVERITIES, STATUSES, STATUS_LABEL, byGroup, openDefects, resultRows, statusOf, suggestDecision, summarize } from './model.js';
import { SAMPLE_TSV } from './sample.js';
import { emptyState, load, save, validateImported } from './store.js';

let state = load();
// Import screen draft: parsed table and column mapping, not saved until the user imports.
let draft = null;
let selectedId = null;
let filter = { text: '', group: '', status: '' };
let notice = '';
let noticeRoute = '';
let resetArmed = false;

const main = document.querySelector('main');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function persist() {
  const error = save(state);
  if (error) setNotice(error);
}

function setNotice(text) {
  notice = text;
  noticeRoute = route();
  const el = document.getElementById('notice');
  if (el) {
    el.textContent = text;
    el.hidden = !text;
  }
}

function route() {
  const name = location.hash.replace(/^#\/?/, '') || (state.cases.length ? 'run' : 'import');
  return ['import', 'run', 'progress', 'signoff'].includes(name) ? name : 'import';
}

function render() {
  const current = route();
  document.querySelectorAll('nav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === `#/${current}` ? 'page' : 'false'));
  document.getElementById('session-title').textContent = state.session.name || 'Untitled UAT session';
  const tester = document.getElementById('tester');
  if (document.activeElement !== tester) tester.value = state.tester;
  const views = { import: viewImport, run: viewRun, progress: viewProgress, signoff: viewSignoff };
  main.innerHTML = `<div id="notice" role="status" class="notice" ${notice ? '' : 'hidden'}>${esc(notice)}</div>${views[current]()}`;
  document.title = `${state.session.name ? `${state.session.name} - ` : ''}UAT Desk`;
}

// ------------------------------------------------------------------ import

function viewImport() {
  const s = state.session;
  const sessionForm = `
<section class="card">
  <h2>Session</h2>
  <div class="grid3">
    <label>Session name<input data-session="name" value="${esc(s.name)}" placeholder="Release 4.2 UAT"></label>
    <label>System under test<input data-session="system" value="${esc(s.system)}" placeholder="Training requests"></label>
    <label>Build or version<input data-session="build" value="${esc(s.build)}" placeholder="4.2.0-rc1"></label>
  </div>
</section>`;

  if (draft) return sessionForm + viewMapping();

  const existing = state.cases.length
    ? `<p class="muted">This session has ${state.cases.length} cases. Importing more lets you replace them or add to them.</p>`
    : '';
  return `${sessionForm}
<section class="card">
  <h2>Test cases</h2>
  ${existing}
  <p>Copy the rows from Excel or Google Sheets, including the header row, and paste them here. A CSV file works too.
  Columns are matched by their header: Id, Title, Steps, Expected result, Group, Criteria, Priority, Tester.</p>
  <label for="paste">Paste from a spreadsheet</label>
  <textarea id="paste" rows="8" placeholder="Id&#9;Title&#9;Steps&#9;Expected result"></textarea>
  <div class="row">
    <button type="button" data-action="parse-paste" class="primary">Read pasted rows</button>
    <label class="file-button">Open CSV file<input type="file" id="file" accept=".csv,.tsv,.txt,text/csv"></label>
    <button type="button" data-action="sample">Try with sample cases</button>
  </div>
</section>`;
}

function viewMapping() {
  const { rows, mapping } = draft;
  const header = rows[0];
  const options = (selected) =>
    `<option value="-1">(none)</option>${header.map((h, i) => `<option value="${i}" ${i === selected ? 'selected' : ''}>${esc(h || `Column ${i + 1}`)}</option>`).join('')}`;
  const { cases, warnings } = toCases(rows, mapping);
  const preview = cases
    .slice(0, 5)
    .map((c) => `<tr><td>${esc(c.id)}</td><td>${esc(c.title)}</td><td>${esc(c.group)}</td><td class="pre">${esc(c.expected)}</td></tr>`)
    .join('');
  const replaceChoice = state.cases.length
    ? `<fieldset class="inline"><legend>This session already has ${state.cases.length} cases</legend>
        <label><input type="radio" name="mode" value="replace" checked> Replace them</label>
        <label><input type="radio" name="mode" value="append"> Add to them</label></fieldset>`
    : '';
  return `
<section class="card">
  <h2>Check the columns</h2>
  <p>${rows.length - 1} rows found. Pick which column holds each field. Title is required.</p>
  <div class="grid4">${FIELDS.map((f) => `<label>${f.label}<select data-map="${f.key}">${options(draft.mapping[f.key])}</select></label>`).join('')}</div>
  <h3>Preview</h3>
  <table class="table"><thead><tr><th>Id</th><th>Title</th><th>Group</th><th>Expected result</th></tr></thead><tbody>${preview || '<tr><td colspan="4">No rows with a title. Check the Title column.</td></tr>'}</tbody></table>
  ${warnings.length ? `<ul class="warnings">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  ${replaceChoice}
  <div class="row">
    <button type="button" class="primary" data-action="import" ${cases.length ? '' : 'disabled'}>Import ${cases.length} cases</button>
    <button type="button" data-action="cancel-import">Cancel</button>
  </div>
</section>`;
}

function startDraft(text) {
  const { rows } = parseTable(text);
  if (rows.length < 2) {
    setNotice('Paste at least a header row and one test case.');
    return;
  }
  draft = { rows, mapping: guessMapping(rows[0]) };
  setNotice('');
  render();
}

function finishImport() {
  const { cases, warnings } = toCases(draft.rows, draft.mapping);
  const mode = document.querySelector('input[name=mode]:checked')?.value ?? 'replace';
  if (mode === 'append') {
    const ids = new Set(state.cases.map((c) => c.id));
    const fresh = cases.filter((c) => !ids.has(c.id));
    state.cases.push(...fresh);
    notice = `${fresh.length} cases added${cases.length > fresh.length ? `, ${cases.length - fresh.length} skipped because their id already exists` : ''}.`;
  } else {
    state.cases = cases;
    state.results = {};
    notice = `${cases.length} cases imported.${warnings.length ? ` ${warnings.length} warnings.` : ''}`;
  }
  draft = null;
  selectedId = state.cases[0]?.id ?? null;
  persist();
  const message = notice;
  location.hash = '#/run';
  render();
  setNotice(message);
}

// ------------------------------------------------------------------ run

function visibleCases() {
  const text = filter.text.toLowerCase();
  return state.cases.filter(
    (c) =>
      (!filter.group || (c.group || 'Ungrouped') === filter.group) &&
      (!filter.status || statusOf(state, c.id) === filter.status) &&
      (!text || `${c.id} ${c.title} ${c.criteria}`.toLowerCase().includes(text)),
  );
}

function viewRun() {
  if (state.cases.length === 0) return emptyHint();
  const cases = visibleCases();
  if (!selectedId || !state.cases.some((c) => c.id === selectedId)) selectedId = cases[0]?.id ?? state.cases[0].id;
  const groups = [...new Set(state.cases.map((c) => c.group || 'Ungrouped'))];
  const s = summarize(state);

  const list = cases
    .map((c) => {
      const st = statusOf(state, c.id);
      return `<li><button type="button" class="case ${c.id === selectedId ? 'selected' : ''}" data-select="${esc(c.id)}" aria-current="${c.id === selectedId}">
        <span class="badge ${st}" aria-label="${STATUS_LABEL[st]}">${badgeIcon(st)}</span>
        <span class="case-id">${esc(c.id)}</span><span class="case-title">${esc(c.title)}</span></button></li>`;
    })
    .join('');

  return `
<div class="run">
  <aside class="card list">
    <div class="filters">
      <input type="search" id="search" placeholder="Search id, title, criteria" value="${esc(filter.text)}" aria-label="Search cases">
      <select id="filter-group" aria-label="Filter by group"><option value="">All groups</option>${groups.map((g) => `<option ${g === filter.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select id="filter-status" aria-label="Filter by status"><option value="">All statuses</option>${STATUSES.map((st) => `<option value="${st}" ${st === filter.status ? 'selected' : ''}>${STATUS_LABEL[st]}</option>`).join('')}</select>
    </div>
    <p class="muted small">${s.executed} of ${s.total} run</p>
    <ul class="cases" aria-label="Test cases">${list || '<li class="muted">No case matches the filter.</li>'}</ul>
  </aside>
  ${viewCase(state.cases.find((c) => c.id === selectedId))}
</div>`;
}

function badgeIcon(status) {
  return { passed: '✓', failed: '✕', blocked: '!', skipped: '–', 'not-run': '○' }[status];
}

function viewCase(c) {
  const r = state.results[c.id] ?? {};
  const st = statusOf(state, c.id);
  const needsDefect = st === 'failed' || st === 'blocked';
  const meta = [c.group, c.criteria && `Criteria: ${c.criteria}`, c.priority && `Priority: ${c.priority}`, c.tester && `Assigned: ${c.tester}`].filter(Boolean);
  const evidence = (r.evidence ?? [])
    .map((e, i) => `<figure><img src="${esc(e.dataUrl)}" alt="${esc(e.name)}"><figcaption>${esc(e.name)} <button type="button" class="link" data-remove-evidence="${i}">Remove</button></figcaption></figure>`)
    .join('');
  return `
<section class="card detail" aria-labelledby="case-title">
  <p class="muted small">${esc(c.id)}${meta.length ? ` · ${meta.map(esc).join(' · ')}` : ''}</p>
  <h2 id="case-title">${esc(c.title)}</h2>
  <div class="two">
    <div><h3>Steps</h3><div class="pre box">${esc(c.steps) || '<span class="muted">No steps given</span>'}</div></div>
    <div><h3>Expected result</h3><div class="pre box">${esc(c.expected) || '<span class="muted">No expected result given</span>'}</div></div>
  </div>
  <h3>Result</h3>
  <div class="status-buttons" role="group" aria-label="Result">
    ${['passed', 'failed', 'blocked', 'skipped'].map((x, i) => `<button type="button" class="status ${x}" data-status="${x}" aria-pressed="${st === x}" title="Shortcut: ${'pfbs'[i]}"><span aria-hidden="true">${badgeIcon(x)}</span> ${STATUS_LABEL[x]}</button>`).join('')}
    ${st !== 'not-run' ? '<button type="button" class="link" data-status="not-run">Clear</button>' : ''}
  </div>
  ${r.by || r.at ? `<p class="muted small">Recorded${r.by ? ` by ${esc(r.by)}` : ''}${r.at ? ` at ${esc(new Date(r.at).toLocaleString())}` : ''}</p>` : ''}
  <label for="actual">Actual result</label>
  <textarea id="actual" data-result="actual" rows="3" placeholder="What happened">${esc(r.actual)}</textarea>
  ${
    needsDefect
      ? `<div class="defect">
    <label for="severity">Severity</label>
    <select id="severity" data-result-select="severity"><option value="">Choose</option>${SEVERITIES.map((sv) => `<option value="${sv}" ${r.severity === sv ? 'selected' : ''}>${sv[0].toUpperCase() + sv.slice(1)}</option>`).join('')}</select>
    <label for="defect">Defect or blocker</label>
    <textarea id="defect" data-result="defect" rows="2" placeholder="Defect id or a short description">${esc(r.defect)}</textarea>
  </div>`
      : ''
  }
  <h3>Evidence</h3>
  <div class="evidence" id="evidence-zone" tabindex="0" aria-label="Evidence. Paste a screenshot here or choose image files.">
    ${evidence}
    <p class="muted small">Paste a screenshot (Ctrl+V) or <label class="link">choose image files<input type="file" id="evidence-file" accept="image/*" multiple hidden></label>.</p>
  </div>
  <div class="row end">
    <button type="button" data-action="prev">Previous</button>
    <button type="button" class="primary" data-action="next">Next case</button>
  </div>
  <p class="muted small">Keys: P pass, F fail, B blocked, S skip, J next, K previous.</p>
</section>`;
}

function setStatus(status) {
  if (!selectedId) return;
  const current = state.results[selectedId] ?? {};
  if (status === 'not-run') {
    const { status: _ignored, by: _b, at: _a, ...rest } = current;
    state.results[selectedId] = rest;
  } else {
    state.results[selectedId] = { ...current, status, by: state.tester || current.by || '', at: new Date().toISOString() };
  }
  persist();
  render();
  if (status === 'failed' || status === 'blocked') document.getElementById('actual')?.focus();
}

function move(step) {
  const cases = visibleCases();
  const index = cases.findIndex((c) => c.id === selectedId);
  const next = cases[Math.min(Math.max(index + step, 0), cases.length - 1)];
  if (next) {
    selectedId = next.id;
    render();
  }
}

async function addEvidence(files) {
  const images = [...files].filter((f) => f.type.startsWith('image/'));
  if (!images.length || !selectedId) return;
  const current = state.results[selectedId] ?? {};
  const added = [];
  for (const file of images) added.push({ name: file.name || `screenshot-${new Date().toISOString().slice(11, 19)}.png`, dataUrl: await shrink(file) });
  state.results[selectedId] = { ...current, evidence: [...(current.evidence ?? []), ...added] };
  persist();
  render();
}

/** Downscale a screenshot so a session with dozens of them still fits in browser storage. */
function shrink(file, maxSide = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    // If the browser cannot decode the image, keep the original file as it is.
    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    };
    img.src = URL.createObjectURL(file);
  });
}

// ------------------------------------------------------------------ progress

function bar(counts, total) {
  if (!total) return '';
  return `<div class="bar" role="img" aria-label="${STATUSES.map((s) => `${STATUS_LABEL[s]} ${counts[s]}`).join(', ')}">${STATUSES.filter((s) => counts[s] > 0)
    .map((s) => `<span class="seg ${s}" style="flex-grow:${counts[s]}" title="${STATUS_LABEL[s]}: ${counts[s]}"></span>`)
    .join('')}</div>`;
}

function viewProgress() {
  if (state.cases.length === 0) return emptyHint();
  const s = summarize(state);
  const groups = byGroup(state);
  const defects = openDefects(state);
  return `
<section class="card">
  <div class="hero"><b>${s.executedPercent}%</b><span>run (${s.executed} of ${s.total}). Pass rate of decided cases: ${s.passRate}%.</span></div>
  ${bar(s.counts, s.total)}
  <ul class="legend">${STATUSES.map((st) => `<li><span class="dot ${st}"></span>${STATUS_LABEL[st]} <b>${s.counts[st]}</b></li>`).join('')}</ul>
</section>
<section class="card">
  <h2>By group</h2>
  <table class="table"><thead><tr><th>Group</th><th class="num">Cases</th>${STATUSES.map((st) => `<th class="num">${STATUS_LABEL[st]}</th>`).join('')}<th>Progress</th></tr></thead>
  <tbody>${groups.map((g) => `<tr><td>${esc(g.group)}</td><td class="num">${g.total}</td>${STATUSES.map((st) => `<td class="num">${g.counts[st] || ''}</td>`).join('')}<td class="barcell">${bar(g.counts, g.total)}</td></tr>`).join('')}</tbody></table>
</section>
<section class="card">
  <h2>Open defects and blockers</h2>
  ${defects.length ? defectTable(defects) : '<p class="muted">None so far.</p>'}
</section>`;
}

function defectTable(defects) {
  return `<table class="table"><thead><tr><th>Case</th><th>Status</th><th>Severity</th><th>Defect</th><th>Actual result</th></tr></thead><tbody>${defects
    .map(
      (d) =>
        `<tr><td><a href="#/run" data-select="${esc(d.case.id)}">${esc(d.case.id)}</a> ${esc(d.case.title)}</td><td>${STATUS_LABEL[d.result.status]}</td><td>${esc(d.result.severity ? d.result.severity[0].toUpperCase() + d.result.severity.slice(1) : 'Not set')}</td><td class="pre">${esc(d.result.defect)}</td><td class="pre">${esc(d.result.actual)}</td></tr>`,
    )
    .join('')}</tbody></table>`;
}

// ------------------------------------------------------------------ sign-off

function viewSignoff() {
  if (state.cases.length === 0) return emptyHint();
  const s = summarize(state);
  const so = state.signoff;
  const suggestion = suggestDecision(state);
  const defects = openDefects(state);
  const session = state.session;
  const caseRows = state.cases
    .map((c) => {
      const st = statusOf(state, c.id);
      return `<tr><td>${esc(c.id)}</td><td>${esc(c.title)}</td><td>${esc(c.group)}</td><td><span class="badge ${st}">${badgeIcon(st)}</span> ${STATUS_LABEL[st]}</td></tr>`;
    })
    .join('');

  return `
<div class="toolbar no-print">
  <button type="button" class="primary" data-action="print">Print or save as PDF</button>
  <label>CSV for <select id="csv-delimiter"><option value=",">Excel (comma)</option><option value=";">Excel, European or Turkish locale (semicolon)</option></select></label>
  <button type="button" data-action="export-csv">Export results as CSV</button>
  <button type="button" data-action="export-json">Export session</button>
  <label class="file-button">Import session<input type="file" id="import-json" accept=".json,application/json"></label>
  <button type="button" class="danger" data-action="reset">${resetArmed ? 'Click again to erase this session' : 'Start a new session'}</button>
</div>
<article class="card report">
  <header class="report-head">
    <h2>UAT sign-off: ${esc(session.name || 'Untitled session')}</h2>
    <dl class="facts">
      <div><dt>System</dt><dd>${esc(session.system || '-')}</dd></div>
      <div><dt>Build</dt><dd>${esc(session.build || '-')}</dd></div>
      <div><dt>Cases</dt><dd>${s.total}</dd></div>
      <div><dt>Run</dt><dd>${s.executed} (${s.executedPercent}%)</dd></div>
      <div><dt>Passed</dt><dd>${s.counts.passed}</dd></div>
      <div><dt>Failed</dt><dd>${s.counts.failed}</dd></div>
      <div><dt>Blocked</dt><dd>${s.counts.blocked}</dd></div>
      <div><dt>Not run</dt><dd>${s.counts['not-run']}</dd></div>
    </dl>
    ${bar(s.counts, s.total)}
  </header>

  <h3>Decision</h3>
  <p class="muted no-print">Suggested from the results: <b>${suggestion.decision ? DECISION_LABEL[suggestion.decision] : '-'}</b>. ${esc(suggestion.reason)} The person signing decides.</p>
  <fieldset class="decision">
    <legend class="sr-only">Decision</legend>
    ${Object.entries(DECISION_LABEL).map(([k, label]) => `<label><input type="radio" name="decision" value="${k}" ${so.decision === k ? 'checked' : ''}> ${label}</label>`).join('')}
  </fieldset>
  <label for="conditions">Conditions and notes</label>
  <textarea id="conditions" data-signoff="conditions" rows="3" placeholder="For example: UAT-09 is fixed and retested before go-live">${esc(so.conditions)}</textarea>
  <div class="grid3">
    <label>Signed by<input data-signoff="name" value="${esc(so.name)}"></label>
    <label>Role<input data-signoff="role" value="${esc(so.role)}" placeholder="Business owner"></label>
    <label>Date<input type="date" data-signoff="date" value="${esc(so.date)}"></label>
  </div>

  <h3>Open defects and blockers</h3>
  ${defects.length ? defectTable(defects) : '<p>None.</p>'}

  <h3>All cases</h3>
  <table class="table"><thead><tr><th>Id</th><th>Title</th><th>Group</th><th>Status</th></tr></thead><tbody>${caseRows}</tbody></table>
</article>`;
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileSlug() {
  return (state.session.name || 'uat-session').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'uat-session';
}

function emptyHint() {
  return `<section class="card"><h2>No test cases yet</h2><p>Start on the <a href="#/import">Cases</a> page: paste them from a spreadsheet or try the sample.</p></section>`;
}

// ------------------------------------------------------------------ events

document.addEventListener('click', (event) => {
  const target = event.target.closest('button, a[data-select]');
  if (!target) return;
  if (target.dataset.action !== 'reset' && resetArmed) resetArmed = false;

  if (target.dataset.select) {
    selectedId = target.dataset.select;
    if (route() !== 'run') location.hash = '#/run';
    render();
    return;
  }
  if (target.dataset.status) return setStatus(target.dataset.status);
  if (target.dataset.removeEvidence !== undefined) {
    const r = state.results[selectedId];
    r.evidence.splice(Number(target.dataset.removeEvidence), 1);
    persist();
    return render();
  }

  switch (target.dataset.action) {
    case 'parse-paste':
      return startDraft(document.getElementById('paste').value);
    case 'sample':
      if (!state.session.name) state.session = { ...state.session, name: 'Training requests 1.0 UAT', system: 'Training requests', build: '1.0.0' };
      return startDraft(SAMPLE_TSV);
    case 'import':
      return finishImport();
    case 'cancel-import':
      draft = null;
      return render();
    case 'next':
      return move(1);
    case 'prev':
      return move(-1);
    case 'print':
      return window.print();
    case 'export-csv': {
      const delimiter = document.getElementById('csv-delimiter').value;
      return download(`${fileSlug()}-results.csv`, toCsv(resultRows(state), delimiter), 'text/csv;charset=utf-8');
    }
    case 'export-json':
      return download(`${fileSlug()}.uat.json`, JSON.stringify(state, null, 2), 'application/json');
    case 'reset':
      if (!resetArmed) {
        resetArmed = true;
        return render();
      }
      resetArmed = false;
      state = emptyState();
      selectedId = null;
      persist();
      location.hash = '#/import';
      render();
      return setNotice('Started a new, empty session.');
  }
});

document.addEventListener('input', (event) => {
  const el = event.target;
  if (el.id === 'tester') state.tester = el.value;
  else if (el.dataset.session) state.session[el.dataset.session] = el.value;
  else if (el.dataset.signoff) state.signoff[el.dataset.signoff] = el.value;
  else if (el.dataset.result && selectedId) state.results[selectedId] = { ...(state.results[selectedId] ?? {}), [el.dataset.result]: el.value };
  else if (el.id === 'search') {
    filter.text = el.value;
    renderKeepingFocus('search');
    return;
  } else return;
  persist();
  if (el.dataset.session === 'name') document.getElementById('session-title').textContent = el.value || 'Untitled UAT session';
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.dataset.map) {
    draft.mapping[el.dataset.map] = Number(el.value);
    return render();
  }
  if (el.dataset.resultSelect && selectedId) {
    state.results[selectedId] = { ...(state.results[selectedId] ?? {}), [el.dataset.resultSelect]: el.value };
    persist();
    return;
  }
  if (el.id === 'filter-group') filter.group = el.value;
  else if (el.id === 'filter-status') filter.status = el.value;
  else if (el.name === 'decision') state.signoff.decision = el.value;
  else if (el.id === 'file' && el.files[0]) return startDraft(decode(await el.files[0].arrayBuffer()));
  else if (el.id === 'evidence-file') return addEvidence(el.files);
  else if (el.id === 'import-json' && el.files[0]) {
    try {
      state = validateImported(JSON.parse(await el.files[0].text()));
      selectedId = null;
      persist();
      render();
      return setNotice(`Session imported: ${state.cases.length} cases.`);
    } catch (error) {
      return setNotice(error.message);
    }
  } else return;
  persist();
  render();
});

document.addEventListener('paste', (event) => {
  if (route() !== 'run') return;
  const files = [...(event.clipboardData?.files ?? [])];
  if (files.some((f) => f.type.startsWith('image/'))) {
    event.preventDefault();
    addEvidence(files);
  }
});

document.addEventListener('keydown', (event) => {
  if (route() !== 'run' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest('input, textarea, select')) return;
  const map = { p: 'passed', f: 'failed', b: 'blocked', s: 'skipped' };
  const key = event.key.toLowerCase();
  if (map[key]) {
    event.preventDefault();
    setStatus(map[key]);
  } else if (key === 'j') move(1);
  else if (key === 'k') move(-1);
});

function renderKeepingFocus(id) {
  const el = document.getElementById(id);
  const pos = el?.selectionStart;
  render();
  const again = document.getElementById(id);
  if (again) {
    again.focus();
    if (pos != null) again.setSelectionRange(pos, pos);
  }
}

window.addEventListener('hashchange', () => {
  if (route() !== noticeRoute) notice = '';
  draft = route() === 'import' ? draft : null;
  render();
});
window.addEventListener('storage', () => {
  state = load();
  render();
});

render();
