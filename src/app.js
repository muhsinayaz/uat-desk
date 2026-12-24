import { FIELDS, decode, guessMapping, parseTable, toCases, toCsv } from './csv.js';
import { dropImages, imageUrl, keepImage, moveImagesIn, withImages } from './images.js';
import { DECISION_LABEL, SEVERITIES, STATUSES, STATUS_LABEL, byGroup, canUndoRound, checkSignature, historyLines, isCarried, markSigned, openDefects, record, replaceCases, resultRows, retestCount, rounds, setResult, startRound, statusOf, suggestDecision, summarize, undoRound } from './model.js';
import { LANGS, fold, getLang, initLang, setLang, t } from './i18n.js';
import { REMINDERS, addPoint, editPoint, localDay, pointsOf, pointsText, removePoint, reviewStatus } from './points.js';
import { dayLabel, esc, findingsReport, pointForm, pointList, reviewBadge, reviewFilterOptions, viewPoints, viewReviewCase } from './review-view.js';
import { SAMPLE } from './sample.js';
import { emptyState, isEmpty, listSessions, load, openLast, remove, save, sessionKey, validateImported } from './store.js';
import { assignGroup, defectText, groupTester, mergeInto, partFor, testers } from './team.js';
import { isOldExcel, isZip, readXlsx } from './xlsx.js';

initLang();
let { id: sessionId, state } = openLast();
// Import screen draft: parsed table and column mapping, not saved until the user imports.
let draft = null;
let selectedId = null;
let filter = { text: '', group: '', status: '', review: '' };
// The point being written, kept across re-renders.
const emptyPoint = () => ({ type: 'question', text: '', askTo: '', due: '' });
let pointDraft = emptyPoint();
let armedPoint = '';
// The filter was changed and no case matches: then there is no case to record a result for.
let noMatch = false;
let notice = '';
let noticeRoute = '';
let armedSession = '';
// Why the last save failed; empty when everything is saved.
let unsaved = '';

const main = document.querySelector('main');

/** Save the session. On failure it says so and returns false. */
function persist() {
  checkSignature(state);
  unsaved = save(sessionId, state) ?? '';
  if (unsaved) setNotice(unsaved);
  return !unsaved;
}

/** Try once more before the open session leaves the screen; what could not be saved exists only there. */
function canLeave() {
  if (!unsaved || persist()) return true;
  setNotice(t('Your last changes are not saved, so this session stays open. Export it, or delete a session you no longer need, and try again.'));
  return false;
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
  return ['sessions', 'import', 'review', 'run', 'points', 'progress', 'signoff'].includes(name) ? name : 'import';
}

function render() {
  const current = route();
  document.querySelectorAll('nav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === `#/${current}` ? 'page' : 'false'));
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));
  document.querySelectorAll('[data-lang]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.lang === getLang())));
  document.getElementById('session-title').textContent = state.session.name || t('Untitled UAT session');
  const tester = document.getElementById('tester');
  tester.placeholder = t('Your name');
  if (document.activeElement !== tester) tester.value = state.tester;
  const views = { sessions: viewSessions, import: viewImport, review: viewReview, run: viewRun, points: () => viewPoints(state, pointDraft, armedPoint), progress: viewProgress, signoff: viewSignoff };
  main.innerHTML = `<div id="notice" role="status" class="notice" ${notice ? '' : 'hidden'}>${esc(notice)}</div>${views[current]()}`;
  fillImages();
  document.title = `${state.session.name ? `${state.session.name} - ` : ''}UAT Desk`;
}

async function fillImages() {
  for (const img of main.querySelectorAll('img[data-image]')) {
    const url = await imageUrl(img.dataset.image);
    if (url) img.src = url;
    else img.alt = `${img.alt} (${t('picture not found in this browser')})`;
  }
}

// ------------------------------------------------------------------ sessions

/** Put another session on screen. The one before stays in the list unless nothing was ever entered in it. */
function switchTo(id, next) {
  if (isEmpty(state)) remove(sessionId);
  sessionId = id;
  state = next;
  selectedId = null;
  draft = null;
  pointDraft = emptyPoint();
  filter = { text: '', group: '', status: '', review: '' };
  persist();
}

function viewSessions() {
  const sessions = listSessions().filter((s) => !isEmpty(s.state));
  const row = ({ id, state: s }) => {
    const sum = summarize(s);
    const current = id === sessionId;
    return `<tr>
      <td><b>${esc(s.session.name || t('Untitled UAT session'))}</b>${current ? ` <span class="tag">${t('Open now')}</span>` : ''}<br><span class="muted small">${esc([s.session.system, s.session.build].filter(Boolean).join(' · '))}</span></td>
      <td class="num">${sum.total}</td><td class="num">${t('{n}%', { n: sum.executedPercent })}</td><td class="num">${s.round ?? 1}</td>
      <td>${s.updatedAt ? esc(dayLabel(localDay(new Date(s.updatedAt)))) : ''}</td>
      <td class="actions">${current ? '' : `<button type="button" data-open-session="${esc(id)}">${t('Open session')}</button>`}
        <button type="button" class="link" data-delete-session="${esc(id)}">${armedSession === id ? t('Click again to delete with its screenshots') : t('Delete')}</button></td></tr>`;
  };
  return `
<section class="card">
  <h2>${t('Sessions')}</h2>
  <p class="muted">${t('One session per release or project. All of them stay in this browser; export the ones that matter.')}</p>
  ${sessions.length ? `<table class="table sessions"><thead><tr><th>${t('Session')}</th><th class="num">${t('Cases')}</th><th class="num">${t('Executed')}</th><th class="num">${t('Round')}</th><th>${t('Last change')}</th><th><span class="sr-only">${t('Actions')}</span></th></tr></thead><tbody>${sessions.map(row).join('')}</tbody></table>` : `<p>${t('No sessions yet.')}</p>`}
  <div class="row"><button type="button" class="primary" data-action="new-session">${t('Start a new session')}</button>
    <label class="file-button">${t('Import session')}<input type="file" id="import-json" accept=".json,application/json"></label></div>
</section>`;
}

/** Cases as the sample import creates them, to recognise a sample session when the language changes. */
function sampleCases(lang) {
  const { rows } = parseTable(SAMPLE[lang].tsv);
  return toCases(rows, guessMapping(rows[0])).cases;
}

/** Switch the interface. Sample content follows the language; anything the user brought in stays as it is. */
function switchLang(next) {
  const previous = getLang();
  if (next === previous || !LANGS.includes(next)) return;
  const pasted = document.getElementById('paste')?.value ?? '';
  const from = SAMPLE[previous].session;
  if (Object.keys(from).every((k) => state.session[k] === from[k])) state.session = { ...state.session, ...SAMPLE[next].session };
  if (JSON.stringify(state.cases) === JSON.stringify(sampleCases(previous))) {
    state.cases = sampleCases(next);
    filter.group = '';
  }
  if (state.signoff.basis) markSigned(state);
  setLang(next);
  // A ?lang= in the address would undo the choice on the next reload.
  if (new URLSearchParams(location.search).has('lang')) history.replaceState(null, '', location.pathname + location.hash);
  if (draft?.sample) startDraft(SAMPLE[next].tsv, true);
  notice = '';
  persist();
  render();
  const paste = document.getElementById('paste');
  if (paste) paste.value = pasted;
}

// ------------------------------------------------------------------ import

function viewImport() {
  const s = state.session;
  const sessionForm = `
<section class="card">
  <h2>${t('Session')}</h2>
  <div class="grid3">
    <label>${t('Session name')}<input data-session="name" value="${esc(s.name)}" placeholder="${t('Release 4.2 UAT')}"></label>
    <label>${t('System under test')}<input data-session="system" value="${esc(s.system)}" placeholder="${t('Training requests')}"></label>
    <label>${t('Build or version')}<input data-session="build" value="${esc(s.build)}" placeholder="4.2.0-rc1"></label>
  </div>
</section>`;

  if (draft) return sessionForm + viewMapping();

  const existing = state.cases.length
    ? `<p class="muted">${t('This session has {n} cases. Importing more lets you replace them or add to them.', { n: state.cases.length })}</p>`
    : '';
  const sampleButton = (cls) => `<button type="button" data-action="sample" class="${cls}">${t('Try with sample cases')}</button>`;
  const intro = state.cases.length
    ? ''
    : `
<section class="card intro">
  <h1>${t('Is the new system ready to go live?')}</h1>
  <p>${t('Go through your test cases with the stakeholders before the build, catch the questions nobody asked, then test and get a sign-off page.')}</p>
  ${sampleButton('primary')}
</section>`;
  return `${intro}${sessionForm}
<section class="card">
  <h2>${t('Test cases')}</h2>
  ${existing}
  <p>${t('Copy the rows from Excel or Google Sheets, including the header row, and paste them here, or open the Excel or CSV file. Columns are matched by their header: Id, Title, Steps, Expected result, Group, Criteria, Priority, Tester.')}</p>
  <label for="paste">${t('Paste from a spreadsheet')}</label>
  <textarea id="paste" rows="8" placeholder="${['Id', 'Title', 'Steps', 'Expected result'].map((h) => t(h)).join('&#9;')}"></textarea>
  <div class="row">
    <button type="button" data-action="parse-paste" class="primary">${t('Read pasted rows')}</button>
    <label class="file-button">${t('Open Excel or CSV file')}<input type="file" id="file" accept=".xlsx,.csv,.tsv,.txt,text/csv"></label>
    ${state.cases.length ? sampleButton('') : ''}
  </div>
</section>${state.cases.length ? viewTeam() : ''}`;
}

/** Hand out the cases and bring the results back, all with files. */
function viewTeam() {
  const groups = [...new Set(state.cases.map((c) => c.group || 'Ungrouped'))];
  const people = testers(state);
  const free = state.cases.filter((c) => !c.tester.trim()).length;
  return `
<section class="card">
  <h2>${t('Testing together')}</h2>
  <p>${t('Give each group of cases to a tester and send everyone their own file. They open it here with Import session, record their results, export the session and send it back. You add the files and get one report.')}</p>
  <h3>${t('1. Who tests what')}</h3>
  <datalist id="people">${people.map((p) => `<option value="${esc(p.name)}"></option>`).join('')}</datalist>
  <div class="grid3">${groups
    .map((g) => {
      const name = groupTester(state, g);
      return `<label>${esc(groupLabel(g))}<input list="people" data-assign="${esc(g)}" value="${esc(name ?? '')}" placeholder="${name === null ? t('Several testers') : t('Name')}"></label>`;
    })
    .join('')}</div>
  <h3>${t('2. Send the files')}</h3>
  <div class="row" id="parts">${people.map((p) => `<button type="button" data-part="${esc(p.name)}">${esc(t('File for {name} ({n})', { name: p.name, n: p.count }))}</button>`).join('') || `<span class="muted">${t('Write at least one name above.')}</span>`}</div>
  ${people.length && free ? `<p class="muted small">${t(free > 1 ? '{n} cases have no tester yet.' : '{n} case has no tester yet.', { n: free })}</p>` : ''}
  <h3>${t('3. Add the results that come back')}</h3>
  <div class="row"><label class="file-button">${t('Add result files')}<input type="file" id="merge-files" accept=".json,application/json" multiple></label>
    <span class="muted small">${t('The newest result of each case is kept. Adding the same file twice changes nothing.')}</span></div>
</section>`;
}

function viewMapping() {
  const { rows, mapping } = draft;
  const header = rows[0];
  const options = (selected) =>
    `<option value="-1">${t('(none)')}</option>${header.map((h, i) => `<option value="${i}" ${i === selected ? 'selected' : ''}>${esc(h || t('Column {n}', { n: i + 1 }))}</option>`).join('')}`;
  const { cases, warnings } = toCases(rows, mapping);
  const preview = cases
    .slice(0, 5)
    .map((c) => `<tr><td>${esc(c.id)}</td><td>${esc(c.title)}</td><td>${esc(c.group)}</td><td class="pre">${esc(c.expected)}</td></tr>`)
    .join('');
  const replaceChoice = state.cases.length
    ? `<fieldset class="inline"><legend>${t('This session already has {n} cases', { n: state.cases.length })}</legend>
        <label><input type="radio" name="mode" value="replace" ${draft.mode === 'append' ? '' : 'checked'}> ${t('Replace them')}</label>
        <label><input type="radio" name="mode" value="append" ${draft.mode === 'append' ? 'checked' : ''}> ${t('Add to them')}</label></fieldset>
        <p class="muted small">${t('Replacing keeps the result of every case whose title, steps and expected result stay the same.')}</p>`
    : '';
  return `
<section class="card">
  <h2>${t('Check the columns')}</h2>
  <p>${t('{n} rows found. Pick which column holds each field. Title is required.', { n: rows.length - 1 })}</p>
  <div class="grid4">${FIELDS.map((f) => `<label>${t(f.label)}<select data-map="${f.key}">${options(draft.mapping[f.key])}</select></label>`).join('')}</div>
  <h3>${t('Preview')}</h3>
  <table class="table"><thead><tr><th>${t('Id')}</th><th>${t('Title')}</th><th>${t('Group')}</th><th>${t('Expected result')}</th></tr></thead><tbody>${preview || `<tr><td colspan="4">${t('No rows with a title. Check the Title column.')}</td></tr>`}</tbody></table>
  ${warnings.length ? `<ul class="warnings">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  ${replaceChoice}
  <div class="row">
    <button type="button" class="primary" data-action="import" ${cases.length ? '' : 'disabled'}>${draft.armed ? t('Import and delete {n} results', { n: draft.armed }) : t('Import {n} cases', { n: cases.length })}</button>
    <button type="button" data-action="cancel-import">${t('Cancel')}</button>
  </div>
</section>`;
}

function startDraft(text, sample = false) {
  startDraftRows(parseTable(text).rows, sample);
}

async function openTable(file) {
  const buffer = await file.arrayBuffer();
  if (isOldExcel(buffer)) return setNotice(t('This is the old Excel format. Save it as .xlsx, or copy the rows and paste them.'));
  if (!isZip(buffer)) return startDraft(decode(buffer));
  try {
    startDraftRows(await readXlsx(buffer));
  } catch {
    setNotice(t('This Excel file could not be read. Copy the rows and paste them instead.'));
  }
}

function startDraftRows(rows, sample = false) {
  if (rows.length < 2) {
    setNotice(t('Paste at least a header row and one test case.'));
    return;
  }
  draft = { rows, mapping: guessMapping(rows[0]), sample, mode: 'replace', armed: 0 };
  setNotice('');
  render();
}

function finishImport() {
  const { cases, warnings } = toCases(draft.rows, draft.mapping);
  const previous = structuredClone(state);
  let lost = [];
  if (draft.mode === 'append' && state.cases.length) {
    const ids = new Set(state.cases.map((c) => c.id));
    const fresh = cases.filter((c) => !ids.has(c.id));
    state.cases.push(...fresh);
    const skipped = cases.length - fresh.length;
    notice = skipped ? t('{n} cases added, {skipped} skipped because their id already exists.', { n: fresh.length, skipped }) : t('{n} cases added.', { n: fresh.length });
  } else {
    // Cases are often corrected in the sheet after a review and imported again. Points always stay.
    const plan = replaceCases(state, cases);
    lost = plan.lost;
    if (lost.length && !draft.armed) {
      draft.armed = lost.length;
      render();
      return setNotice(t('{n} recorded results belong to cases that changed or are no longer in the list. They will be deleted. Press the button again to go on.', { n: lost.length }));
    }
    Object.assign(state, plan.next);
    notice = t('{n} cases imported.', { n: cases.length }) + (warnings.length ? ` ${t('{n} warnings.', { n: warnings.length })}` : '');
  }
  const message = notice;
  if (!persist()) {
    // Back to what is stored: nothing is unsaved any more.
    state = previous;
    unsaved = '';
    return;
  }
  dropImages(lost, state);
  draft = null;
  selectedId = state.cases[0]?.id ?? null;
  location.hash = '#/run';
  render();
  setNotice(message);
}

// ------------------------------------------------------------------ run

function visibleCases() {
  const text = fold(filter.text);
  return state.cases.filter(
    (c) =>
      (!filter.group || (c.group || 'Ungrouped') === filter.group) &&
      (route() === 'review' ? !filter.review || reviewStatus(state, c.id) === filter.review : !filter.status || statusOf(state, c.id) === filter.status) &&
      (!text || fold(`${c.id} ${c.title} ${c.criteria}`).includes(text)),
  );
}

/** The filterable case list on the left, shared by the review and the run screens. */
function caseList({ badge, statusFilter, count }) {
  const cases = visibleCases();
  if (!selectedId || !state.cases.some((c) => c.id === selectedId)) selectedId = cases[0]?.id ?? state.cases[0].id;
  const groups = [...new Set(state.cases.map((c) => c.group || 'Ungrouped'))];
  const list = cases
    .map(
      (c) => `<li><button type="button" class="case ${c.id === selectedId ? 'selected' : ''}" data-select="${esc(c.id)}" aria-current="${c.id === selectedId}">
        ${badge(c.id)}
        <span class="case-id">${esc(c.id)}</span><span class="case-title">${esc(c.title)}</span></button></li>`,
    )
    .join('');
  return `
  <aside class="card list">
    <div class="filters">
      <input type="search" id="search" placeholder="${t('Search id, title, criteria')}" value="${esc(filter.text)}" aria-label="${t('Search cases')}">
      <select id="filter-group" aria-label="${t('Filter by group')}"><option value="">${t('All groups')}</option>${groups.map((g) => `<option value="${esc(g)}" ${g === filter.group ? 'selected' : ''}>${esc(groupLabel(g))}</option>`).join('')}</select>
      ${statusFilter}
    </div>
    <p class="muted small">${count}</p>
    <ul class="cases" aria-label="${t('Test cases')}">${list || `<li class="muted">${t('No case matches the filter.')}</li>`}</ul>
  </aside>`;
}

function viewReview() {
  if (state.cases.length === 0) return emptyHint();
  const agreed = state.cases.filter((c) => reviewStatus(state, c.id) === 'agreed').length;
  const list = caseList({
    badge: (id) => reviewBadge(reviewStatus(state, id)),
    statusFilter: `<select id="filter-review" aria-label="${t('Filter by status')}"><option value="">${t('All statuses')}</option>${reviewFilterOptions(filter.review)}</select>`,
    count: t('{done} of {total} agreed', { done: agreed, total: state.cases.length }),
  });
  return `<p class="lead">${t('Open this screen in a meeting with the stakeholders, before the build if you can. Read each case aloud and agree on it, or write down what is still unclear.')}</p>
<div class="run">${list}${noMatch ? noMatchCard() : viewReviewCase(state, state.cases.find((c) => c.id === selectedId), pointDraft)}</div>`;
}

function viewRun() {
  if (state.cases.length === 0) return emptyHint();
  const s = summarize(state);
  const list = caseList({
    badge: (id) => {
      const st = statusOf(state, id);
      return `<span class="badge ${st}" aria-label="${t(STATUS_LABEL[st])}">${badgeIcon(st)}</span>`;
    },
    statusFilter: `<select id="filter-status" aria-label="${t('Filter by status')}"><option value="">${t('All statuses')}</option>${STATUSES.map((st) => `<option value="${st}" ${st === filter.status ? 'selected' : ''}>${t(STATUS_LABEL[st])}</option>`).join('')}</select>`,
    count: t('{done} of {total} run', { done: s.executed, total: s.total }),
  });
  return `${s.counts['not-run'] === 0 ? retestCard() : ''}<div class="run">${list}${noMatch ? noMatchCard() : viewCase(state.cases.find((c) => c.id === selectedId))}</div>`;
}

/** Offers the next round once there is something to test again, and the way back while the new round is empty. */
function retestCard() {
  const n = retestCount(state);
  const next = (state.round ?? 1) + 1;
  if (n) {
    return `<section class="card retest"><p>${t(n > 1 ? '{n} cases failed or are blocked. When the fixes are in, test only those again.' : '{n} case failed or is blocked. When the fix is in, test only that one again.', { n })}</p>
    <button type="button" data-action="start-round">${t('Start round {n}', { n: next })}</button></section>`;
  }
  return canUndoRound(state) ? `<section class="card retest"><p>${t('Round {n} has started. Nothing is recorded in it yet.', { n: state.round })}</p><button type="button" data-action="undo-round">${t('Go back to round {n}', { n: state.round - 1 })}</button></section>` : '';
}

function roundsTable() {
  if ((state.round ?? 1) < 2) return '';
  const day = (at) => (at ? dayLabel(localDay(new Date(at))) : '');
  return `<h3>${t('Rounds')}</h3>
  <table class="table"><thead><tr><th>${t('Round')}</th><th>${t('Date')}</th><th class="num">${t('Executed')}</th>${['passed', 'failed', 'blocked', 'skipped'].map((st) => `<th class="num">${t(STATUS_LABEL[st])}</th>`).join('')}</tr></thead>
  <tbody>${rounds(state).map((r) => `<tr><td>${r.round}</td><td>${esc([...new Set([day(r.from), day(r.to)])].filter(Boolean).join(' - '))}</td><td class="num">${r.total}</td>${['passed', 'failed', 'blocked', 'skipped'].map((st) => `<td class="num">${r.counts[st] || ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** After a filter change the case on the right has to be one from the list, or a result lands on the wrong case. */
function followFilter() {
  const cases = visibleCases();
  noMatch = cases.length === 0;
  if (!noMatch && !cases.some((c) => c.id === selectedId)) selectedId = cases[0].id;
}

const noMatchCard = () => `<section class="card detail"><p class="muted">${t('No case matches the filter.')}</p></section>`;

function groupLabel(group) {
  return group === 'Ungrouped' ? t(group) : group;
}

function severityLabel(severity) {
  const text = t(severity);
  return text.charAt(0).toLocaleUpperCase(getLang()) + text.slice(1);
}

function recordedLine(r) {
  const at = r.at && new Date(r.at).toLocaleString(getLang() === 'tr' ? 'tr' : undefined);
  if (r.by && at) return t('Recorded by {by} at {at}', { by: r.by, at });
  return at ? t('Recorded at {at}', { at }) : t('Recorded by {by}', { by: r.by });
}

function badgeIcon(status) {
  return { passed: '✓', failed: '✕', blocked: '!', skipped: '–', 'not-run': '○' }[status];
}

function viewCase(c) {
  const r = state.results[c.id] ?? {};
  const st = statusOf(state, c.id);
  const carried = isCarried(state, c.id);
  const needsDefect = st === 'failed' || st === 'blocked';
  const meta = [c.group, c.criteria && `${t('Criteria')}: ${c.criteria}`, c.priority && `${t('Priority')}: ${c.priority}`, c.tester && `${t('Assigned')}: ${c.tester}`].filter(Boolean);
  const evidence = (r.evidence ?? [])
    .map((e, i) => `<figure><img ${e.key ? `data-image="${esc(e.key)}"` : `src="${esc(e.dataUrl)}"`} alt="${esc(e.name)}"><figcaption>${esc(e.name)} <button type="button" class="link" data-remove-evidence="${i}">${t('Remove')}</button></figcaption></figure>`)
    .join('');
  return `
<section class="card detail" aria-labelledby="case-title">
  <p class="muted small">${esc(c.id)}${meta.length ? ` · ${meta.map(esc).join(' · ')}` : ''}</p>
  <h2 id="case-title">${esc(c.title)}</h2>
  <div class="two">
    <div><h3>${t('Steps')}</h3><div class="pre box">${esc(c.steps) || `<span class="muted">${t('No steps given')}</span>`}</div></div>
    <div><h3>${t('Expected result')}</h3><div class="pre box">${esc(c.expected) || `<span class="muted">${t('No expected result given')}</span>`}</div></div>
  </div>
  ${r.history?.length ? `<h3>${t('Earlier rounds')}</h3><ul class="history">${historyLines(r).map((line) => `<li class="pre">${esc(line)}</li>`).join('')}</ul>` : ''}
  <h3>${t('Result')}${(state.round ?? 1) > 1 ? ` <span class="muted">${t('Round {n}', { n: r.status ? (r.round ?? 1) : state.round })}</span>` : ''}</h3>
  <div class="status-buttons" role="group" aria-label="${t('Result')}">
    ${['passed', 'failed', 'blocked', 'skipped'].map((x, i) => `<button type="button" class="status ${x}" data-status="${x}" aria-pressed="${st === x}" title="${t('Shortcut: {key}', { key: 'PFBS'[i] })}"><span aria-hidden="true">${badgeIcon(x)}</span> ${t(STATUS_LABEL[x])}</button>`).join('')}
    ${st !== 'not-run' && !carried ? `<button type="button" class="link" data-status="not-run">${t('Clear')}</button>` : ''}
  </div>
  ${r.by || r.at ? `<p class="muted small">${esc(recordedLine(r))}</p>` : ''}
  ${carried ? `<div class="row"><button type="button" data-status="not-run">${t('Test again in round {n}', { n: state.round })}</button><span class="muted small">${t('This result is from an earlier round and stays as it is.')}</span></div>` : ''}
  <fieldset class="plain" ${carried ? 'disabled' : ''}>
  <label for="actual">${t('Actual result')}</label>
  <textarea id="actual" data-result="actual" rows="3" placeholder="${t('What happened')}">${esc(r.actual)}</textarea>
  ${
    needsDefect
      ? `<div class="defect">
    <label for="severity">${t('Severity')}</label>
    <select id="severity" data-result-select="severity"><option value="">${t('Choose')}</option>${SEVERITIES.map((sv) => `<option value="${sv}" ${r.severity === sv ? 'selected' : ''}>${severityLabel(sv)}</option>`).join('')}</select>
    <label for="defect">${t('Defect or blocker')}</label>
    <textarea id="defect" data-result="defect" rows="2" placeholder="${t('Defect id or a short description')}">${esc(r.defect)}</textarea>
    <div class="row"><button type="button" data-action="copy-defect">${t('Copy as bug report')}</button><span class="muted small">${t('Steps, expected and actual result as text, ready for Jira or an email.')}</span></div>
  </div>`
      : ''
  }
  <h3>${t('Evidence')}</h3>
  <div class="evidence" id="evidence-zone" tabindex="0" aria-label="${t('Evidence. Paste a screenshot here or choose image files.')}">
    ${evidence}
    <p class="muted small">${t('Paste a screenshot (Ctrl+V) or')} <label class="link">${t('choose image files')}<input type="file" id="evidence-file" accept="image/*" multiple hidden></label>.</p>
  </div>
  </fieldset>
  <h3>${t('Did something new come up?')}</h3>
  <p class="muted small">${t('If it works as agreed but something was never discussed, write it down here. The case can still pass.')}</p>
  ${pointForm(c.id, pointDraft)}
  ${pointList(pointsOf(state, c.id), state, { showCase: false, armed: armedPoint })}
  <div class="row end">
    <button type="button" data-action="prev">${t('Previous')}</button>
    <button type="button" class="primary" data-action="next">${t('Next case')}</button>
  </div>
  <p class="muted small">${t('Keys: P pass, F fail, B blocked, S skip, J next, K previous.')}</p>
</section>`;
}

function setStatus(status) {
  if (!selectedId || noMatch) return;
  notice = '';
  setResult(state, selectedId, status === 'not-run' ? undefined : status);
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
  if (!images.length || !selectedId || noMatch || isCarried(state, selectedId)) return;
  const [id, session, round] = [selectedId, sessionId, state.round];
  const added = [];
  for (const file of images) added.push({ name: file.name || `screenshot-${new Date().toISOString().slice(11, 19)}.png`, ...(await keepImage(await shrink(file))) });
  // Another session or round was opened while the pictures were stored: they do not belong there.
  if (session !== sessionId || round !== state.round || isCarried(state, id) || !state.cases.some((c) => c.id === id)) {
    dropImages([{ evidence: added }]);
    return setNotice(t('The screenshots were not added because another session or round was opened. Add them again.'));
  }
  record(state, id, { evidence: [...(state.results[id]?.evidence ?? []), ...added] });
  persist();
  render();
}

/** Downscale a screenshot so sessions with many of them stay small and quick to export. */
function shrink(file, maxSide = 1280) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.82);
    };
    // If the browser cannot decode the image, keep the original file as it is.
    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      resolve(file);
    };
    img.src = URL.createObjectURL(file);
  });
}

// ------------------------------------------------------------------ progress

function bar(counts, total) {
  if (!total) return '';
  return `<div class="bar" role="img" aria-label="${STATUSES.map((s) => `${t(STATUS_LABEL[s])} ${counts[s]}`).join(', ')}">${STATUSES.filter((s) => counts[s] > 0)
    .map((s) => `<span class="seg ${s}" style="flex-grow:${counts[s]}" title="${t(STATUS_LABEL[s])}: ${counts[s]}"></span>`)
    .join('')}</div>`;
}

function viewProgress() {
  if (state.cases.length === 0) return emptyHint();
  const s = summarize(state);
  const groups = byGroup(state);
  const defects = openDefects(state);
  return `${retestCard()}
<section class="card">
  <div class="hero"><b>${t('{n}%', { n: s.executedPercent })}</b><span>${t('run ({done} of {total}). Pass rate of decided cases: {rate}%.', { done: s.executed, total: s.total, rate: s.passRate })}</span></div>
  ${bar(s.counts, s.total)}
  <ul class="legend">${STATUSES.map((st) => `<li><span class="dot ${st}"></span>${t(STATUS_LABEL[st])} <b>${s.counts[st]}</b></li>`).join('')}</ul>
  ${roundsTable()}
</section>
<section class="card">
  <h2>${t('By group')}</h2>
  <table class="table"><thead><tr><th>${t('Group')}</th><th class="num">${t('Cases')}</th>${STATUSES.map((st) => `<th class="num">${t(STATUS_LABEL[st])}</th>`).join('')}<th>${t('Progress')}</th></tr></thead>
  <tbody>${groups.map((g) => `<tr><td>${esc(groupLabel(g.group))}</td><td class="num">${g.total}</td>${STATUSES.map((st) => `<td class="num">${g.counts[st] || ''}</td>`).join('')}<td class="barcell">${bar(g.counts, g.total)}</td></tr>`).join('')}</tbody></table>
</section>
<section class="card">
  <h2>${t('Open defects and blockers')}</h2>
  ${defects.length ? defectTable(defects) : `<p class="muted">${t('None so far.')}</p>`}
</section>`;
}

function defectTable(defects) {
  return `<table class="table"><thead><tr><th>${t('Case')}</th><th>${t('Status')}</th><th>${t('Severity')}</th><th>${t('Defect')}</th><th>${t('Actual result')}</th></tr></thead><tbody>${defects
    .map(
      (d) =>
        `<tr><td><a href="#/run" data-select="${esc(d.case.id)}">${esc(d.case.id)}</a> ${esc(d.case.title)}</td><td>${t(STATUS_LABEL[d.result.status])}</td><td>${esc(d.result.severity ? severityLabel(d.result.severity) : t('Not set'))}</td><td class="pre">${esc(d.result.defect)}</td><td class="pre">${esc(d.result.actual)}</td></tr>`,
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
      return `<tr><td>${esc(c.id)}</td><td>${esc(c.title)}</td><td>${esc(c.group)}</td><td><span class="badge ${st}">${badgeIcon(st)}</span> ${t(STATUS_LABEL[st])}</td></tr>`;
    })
    .join('');

  return `
<div class="toolbar no-print">
  <button type="button" class="primary" data-action="print">${t('Print or save as PDF')}</button>
  <label>${t('CSV for')} <select id="csv-delimiter"><option value=",">${t('Excel (comma)')}</option><option value=";" ${getLang() === 'tr' ? 'selected' : ''}>${t('Excel, European or Turkish locale (semicolon)')}</option></select></label>
  <button type="button" data-action="export-csv">${t('Export results as CSV')}</button>
  <button type="button" data-action="export-json">${t('Export session')}</button>
  <label class="file-button">${t('Import session')}<input type="file" id="import-json" accept=".json,application/json"></label>
  <button type="button" data-action="new-session">${t('Start a new session')}</button>
</div>
<article class="card report">
  <header class="report-head">
    <h2>${esc(t('UAT sign-off: {name}', { name: session.name || t('Untitled session') }))}</h2>
    <dl class="facts">
      <div><dt>${t('System')}</dt><dd>${esc(session.system || '-')}</dd></div>
      <div><dt>${t('Build')}</dt><dd>${esc(session.build || '-')}</dd></div>
      <div><dt>${t('Cases')}</dt><dd>${s.total}</dd></div>
      <div><dt>${t('Executed')}</dt><dd>${s.executed} (${t('{n}%', { n: s.executedPercent })})</dd></div>
      <div><dt>${t('Passed')}</dt><dd>${s.counts.passed}</dd></div>
      <div><dt>${t('Failed')}</dt><dd>${s.counts.failed}</dd></div>
      <div><dt>${t('Blocked')}</dt><dd>${s.counts.blocked}</dd></div>
      <div><dt>${t('Not run')}</dt><dd>${s.counts['not-run']}</dd></div>
    </dl>
    ${bar(s.counts, s.total)}
  </header>

  <h3>${t('Decision')}</h3>
  ${so.previous?.decision ? `<p class="stale">${esc(t('The results changed after an earlier decision ({decision}). It no longer applies; decide and sign again.', { decision: [t(DECISION_LABEL[so.previous.decision]), so.previous.name, dayLabel(so.previous.date)].filter(Boolean).join(', ') }))}</p>` : ''}
  <p class="muted no-print">${t('Suggested from the results:')} <b>${suggestion.decision ? t(DECISION_LABEL[suggestion.decision]) : '-'}</b>. ${esc(suggestion.reason)} ${t('The person signing decides.')}</p>
  <fieldset class="decision">
    <legend class="sr-only">${t('Decision')}</legend>
    ${Object.entries(DECISION_LABEL).map(([k, label]) => `<label><input type="radio" name="decision" value="${k}" ${so.decision === k ? 'checked' : ''}> ${t(label)}</label>`).join('')}
  </fieldset>
  <label for="conditions">${t('Conditions and notes')}</label>
  <textarea id="conditions" data-signoff="conditions" rows="3" placeholder="${t('For example: UAT-09 is fixed and retested before go-live')}">${esc(so.conditions)}</textarea>
  <div class="grid3">
    <label>${t('Signed by')}<input data-signoff="name" value="${esc(so.name)}"></label>
    <label>${t('Role')}<input data-signoff="role" value="${esc(so.role)}" placeholder="${t('Business owner')}"></label>
    <label>${t('Date')}<input type="date" data-signoff="date" value="${esc(so.date)}"></label>
  </div>

  <h3>${t('Open defects and blockers')}</h3>
  ${defects.length ? defectTable(defects) : `<p>${t('None.')}</p>`}

  ${roundsTable()}

  ${findingsReport(state, s.counts.failed)}

  <h3>${t('All cases')}</h3>
  <table class="table"><thead><tr><th>${t('Id')}</th><th>${t('Title')}</th><th>${t('Group')}</th><th>${t('Status')}</th></tr></thead><tbody>${caseRows}</tbody></table>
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

function slug(text) {
  return fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function fileSlug() {
  return slug(state.session.name) || 'uat-session';
}

async function exportFile(session, name) {
  const { copy, missing } = await withImages(session);
  download(name, JSON.stringify(copy, null, 2), 'application/json');
  if (missing.length) setNotice(t('The file is not complete. These screenshots could not be read: {names}. Do not delete the session here.', { names: missing.join(', ') }));
}

/** The answer shows on the button itself: the notice at the top may be out of sight. */
function copyText(text, button) {
  const say = (message) => {
    const label = button.textContent;
    button.textContent = message;
    setTimeout(() => (button.textContent = label), 2000);
  };
  return navigator.clipboard.writeText(text).then(
    () => say(t('Copied')),
    () => say(t('The browser did not allow copying.')),
  );
}

/** Add returned files one after the other. A file that does not fit is named, the rest still counts. */
async function mergeFiles(files) {
  const id = sessionId;
  const lines = [];
  for (const file of files) {
    try {
      const incoming = validateImported(JSON.parse(await file.text()));
      await moveImagesIn(incoming);
      if (id !== sessionId) return dropImages(incoming.results);
      const before = structuredClone(state);
      const sum = mergeInto(state, incoming);
      if (!sum.matched) {
        dropImages(incoming.results);
        lines.push(t('{file}: this file belongs to another session or its cases are different, nothing was added.', { file: file.name }));
        continue;
      }
      checkSignature(state);
      const failed = save(sessionId, state);
      if (failed) {
        state = before;
        dropImages(incoming.results, before);
        lines.push(`${file.name}: ${failed}`);
        continue;
      }
      dropImages([...Object.values(before.results), ...Object.values(incoming.results)], state);
      lines.push(
        [
          t('{file}: results added: {n}, points added: {points}.', { file: file.name, n: sum.updated, points: sum.points }),
          sum.older && t('Older results left out: {n}.', { n: sum.older }),
          sum.unknown && t('Cases skipped because they are different here: {n}.', { n: sum.unknown }),
        ].filter(Boolean).join(' '),
      );
    } catch (error) {
      lines.push(`${file.name}: ${error instanceof SyntaxError ? t('This file is not a UAT Desk session export.') : error.message}`);
    }
  }
  render();
  setNotice(lines.join('\n'));
  window.scrollTo(0, 0);
}

function emptyHint() {
  return `<section class="card"><h2>${t('No test cases yet')}</h2><p>${t('Start on the <a href="#/import">Cases</a> page: paste them from a spreadsheet or try the sample.')}</p></section>`;
}

// ------------------------------------------------------------------ events

document.addEventListener('click', (event) => {
  const target = event.target.closest('button, a[data-select]');
  if (!target) return;
  if (!target.dataset.deleteSession) armedSession = '';
  if (!target.dataset.deletePoint) armedPoint = '';

  if (target.dataset.lang) return switchLang(target.dataset.lang);
  if (target.dataset.select) {
    selectedId = target.dataset.select;
    if (target.matches('a')) location.hash = target.getAttribute('href');
    render();
    return;
  }
  if (target.dataset.status) return setStatus(target.dataset.status);
  if (target.dataset.removeEvidence !== undefined) {
    const evidence = state.results[selectedId].evidence;
    const gone = evidence[Number(target.dataset.removeEvidence)];
    record(state, selectedId, { evidence: evidence.filter((e) => e !== gone) });
    if (persist()) dropImages([{ evidence: [gone] }]);
    return render();
  }

  if (target.dataset.openSession) {
    if (!canLeave()) return;
    const next = load(target.dataset.openSession);
    if (next) switchTo(target.dataset.openSession, next);
    location.hash = next?.cases.length ? '#/progress' : '#/import';
    return render();
  }
  if (target.dataset.deleteSession) {
    const id = target.dataset.deleteSession;
    if (armedSession !== id) {
      armedSession = id;
      return render();
    }
    armedSession = '';
    const gone = load(id);
    remove(id);
    dropImages(gone?.results ?? {});
    if (id === sessionId) {
      state = emptyState();
      switchTo(crypto.randomUUID(), { ...emptyState() });
    }
    return render();
  }
  if (target.dataset.pointType) {
    pointDraft.type = target.dataset.pointType;
    return renderAndFocus('point-text');
  }
  if (target.dataset.reminder) {
    pointDraft = { ...pointDraft, type: 'question', text: t(REMINDERS[target.dataset.reminder]) };
    return renderAndFocus('point-text');
  }
  if (target.dataset.togglePoint) {
    const point = state.points.find((p) => p.id === target.dataset.togglePoint);
    editPoint(state, point.id, { done: !point.done });
    persist();
    return render();
  }
  if (target.dataset.deletePoint) {
    // The second click deletes, so one stray click cannot lose a note.
    const id = target.dataset.deletePoint;
    if (armedPoint === id) removePoint(state, id);
    armedPoint = armedPoint === id ? '' : id;
    persist();
    return render();
  }

  if (target.dataset.part) {
    const name = target.dataset.part;
    return exportFile(partFor(state, name), `${fileSlug()}-${slug(name) || 'tester'}.uat.json`);
  }

  switch (target.dataset.action) {
    case 'agree':
      if (state.review[selectedId]) delete state.review[selectedId];
      else state.review[selectedId] = 'agreed';
      persist();
      return render();
    case 'add-point':
      if (!pointDraft.text.trim()) {
        setNotice(t('Write the point first.'));
        return document.getElementById('point-text').focus();
      }
      // A general point belongs to the phase the session is in: before the first result it is still the review.
      addPoint(state, { ...pointDraft, caseId: target.dataset.case, phase: route() === 'run' || (route() === 'points' && summarize(state).executed > 0) ? 'test' : 'review' });
      pointDraft = { ...emptyPoint(), askTo: pointDraft.askTo };
      notice = '';
      persist();
      return render();
    case 'copy-points':
      return copyText(pointsText(state, dayLabel), target);
    case 'copy-defect':
      return copyText(defectText(state, state.cases.find((c) => c.id === selectedId)), target);
    case 'parse-paste':
      return startDraft(document.getElementById('paste').value);
    case 'sample':
      if (!state.session.name) state.session = { ...state.session, ...SAMPLE[getLang()].session };
      return startDraft(SAMPLE[getLang()].tsv, true);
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
    case 'export-json': {
      const name = `${fileSlug()}.uat.json`;
      return exportFile(state, name);
    }
    case 'start-round':
      startRound(state);
      filter.status = '';
      selectedId = state.cases.find((c) => statusOf(state, c.id) === 'not-run')?.id ?? selectedId;
      persist();
      location.hash = '#/run';
      return render();
    case 'undo-round':
      undoRound(state);
      persist();
      return render();
    case 'new-session': {
      if (!canLeave()) return;
      const kept = !isEmpty(state);
      switchTo(crypto.randomUUID(), { ...emptyState(), tester: state.tester });
      location.hash = '#/import';
      render();
      return setNotice(kept ? t('New session started. The previous one is under Sessions; click the name at the top.') : t('New session started.'));
    }
  }
});

document.addEventListener('input', (event) => {
  const el = event.target;
  if (el.id === 'tester') state.tester = el.value;
  else if (el.dataset.session) state.session[el.dataset.session] = el.value;
  else if (el.dataset.signoff) {
    state.signoff[el.dataset.signoff] = el.value;
    markSigned(state);
  }
  else if (el.dataset.draft) {
    pointDraft[el.dataset.draft] = el.value;
    return;
  } else if (el.dataset.point) editPoint(state, el.dataset.point, { [el.dataset.field]: el.value });
  else if (el.dataset.result && selectedId) record(state, selectedId, { [el.dataset.result]: el.value });
  else if (el.id === 'search') {
    filter.text = el.value;
    followFilter();
    renderKeepingFocus('search');
    return;
  } else return;
  persist();
  if (el.dataset.session === 'name') document.getElementById('session-title').textContent = el.value || t('Untitled UAT session');
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.dataset.assign) {
    assignGroup(state, el.dataset.assign, el.value);
    persist();
    // The next field already has the focus, so only the buttons below are redrawn.
    const view = document.createElement('template');
    view.innerHTML = viewTeam();
    document.getElementById('parts').replaceWith(view.content.getElementById('parts'));
    return;
  }
  if (el.id === 'merge-files' && el.files.length) return mergeFiles([...el.files]);
  if (el.dataset.map) {
    draft.mapping[el.dataset.map] = Number(el.value);
    draft.armed = 0;
    return render();
  }
  if (el.dataset.resultSelect && selectedId) {
    record(state, selectedId, { [el.dataset.resultSelect]: el.value });
    persist();
    return;
  }
  if (el.name === 'mode') {
    draft.mode = el.value;
    draft.armed = 0;
    return render();
  }
  if (el.id.startsWith('filter-')) {
    filter[el.id.slice(7)] = el.value;
    followFilter();
    return render();
  }
  if (el.name === 'decision') {
    state.signoff.decision = el.value;
    markSigned(state);
  }
  else if (el.id === 'file' && el.files[0]) return openTable(el.files[0]);
  else if (el.id === 'evidence-file') return addEvidence(el.files);
  else if (el.id === 'import-json' && el.files[0]) {
    try {
      if (!canLeave()) return;
      const incoming = validateImported(JSON.parse(await el.files[0].text()));
      incoming.shareId ||= crypto.randomUUID();
      await moveImagesIn(incoming);
      const id = crypto.randomUUID();
      // Save before leaving the open session: if there is no room, everything stays as it was.
      const failed = save(id, incoming);
      if (failed) {
        dropImages(incoming.results);
        return setNotice(failed);
      }
      switchTo(id, incoming);
      location.hash = '#/signoff';
      render();
      return setNotice(t('Session imported: {n} cases.', { n: state.cases.length }));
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
  if (!['run', 'review'].includes(route()) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest('input, textarea, select')) return;
  const map = { p: 'passed', f: 'failed', b: 'blocked', s: 'skipped' };
  const key = event.key.toLowerCase();
  if (map[key] && route() === 'run') {
    event.preventDefault();
    setStatus(map[key]);
  } else if (key === 'j') move(1);
  else if (key === 'k') move(-1);
});

function renderAndFocus(id) {
  render();
  const el = document.getElementById(id);
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
}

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

window.addEventListener('beforeunload', (event) => {
  if (unsaved) event.preventDefault();
});
window.addEventListener('hashchange', () => {
  if (route() !== noticeRoute) notice = unsaved;
  // The review and the run screens have their own status filter.
  noMatch = false;
  if (state.cases.length && (filter.text || filter.group || filter.status || filter.review)) followFilter();
  draft = route() === 'import' ? draft : null;
  render();
  window.scrollTo(0, 0);
});
// The same session changed in another tab.
window.addEventListener('storage', (event) => {
  if (event.key !== sessionKey(sessionId)) return;
  if (!event.newValue) {
    // Deleted there. Going on here would bring back half of it.
    sessionId = crypto.randomUUID();
    unsaved = '';
    state = emptyState();
    selectedId = null;
    draft = null;
    location.hash = '#/sessions';
    render();
    return setNotice(t('This session was deleted in another tab.'));
  }
  state = load(sessionId) ?? state;
  render();
});

render();
// Sessions from before had their screenshots inside; move them to the bigger store.
const opened = { id: sessionId, state };
moveImagesIn(state).then((moved) => moved && opened.id === sessionId && opened.state === state && persist());
