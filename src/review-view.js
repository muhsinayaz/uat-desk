// Markup for the review screen, the open points screen and the point form. State comes in as arguments.
import { getLang, t } from './i18n.js';
import { POINT_LABEL, POINT_TYPES, REMINDERS, REVIEW_LABEL, REVIEW_STATUSES, byPerson, isOverdue, pointSummary, pointsOf, reviewStatus } from './points.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function dayLabel(day) {
  return day ? new Date(`${day}T00:00`).toLocaleDateString(getLang() === 'tr' ? 'tr' : undefined) : '';
}

const REVIEW_ICON = { pending: '○', open: '?', agreed: '✓' };
const REVIEW_CLASS = { pending: 'not-run', open: 'blocked', agreed: 'passed' };

export function reviewBadge(status) {
  return `<span class="badge ${REVIEW_CLASS[status]}" aria-label="${t(REVIEW_LABEL[status])}">${REVIEW_ICON[status]}</span>`;
}

export function reviewFilterOptions(selected) {
  return REVIEW_STATUSES.map((s) => `<option value="${s}" ${s === selected ? 'selected' : ''}>${t(REVIEW_LABEL[s])}</option>`).join('');
}

export function viewReviewCase(state, c, draft) {
  const status = reviewStatus(state, c.id);
  return `
<section class="card detail" aria-labelledby="case-title">
  <p class="muted small">${[c.id, c.group, c.criteria].filter(Boolean).map(esc).join(' · ')}</p>
  <h2 id="case-title">${esc(c.title)}</h2>
  <div class="two">
    <div><h3>${t('Steps')}</h3><div class="pre box">${esc(c.steps) || `<span class="muted">${t('No steps given')}</span>`}</div></div>
    <div><h3>${t('Expected result')}</h3><div class="pre box">${esc(c.expected) || `<span class="muted">${t('No expected result given')}</span>`}</div></div>
  </div>
  <h3>${t('Is this how it should work?')}</h3>
  <div class="status-buttons" role="group" aria-label="${t('Is this how it should work?')}">
    <button type="button" class="status passed" data-action="agree" aria-pressed="${status === 'agreed'}" ${status === 'open' ? 'disabled' : ''}><span aria-hidden="true">✓</span> ${t('Yes, agreed')}</button>
    <button type="button" data-point-type="question">${t('There is a question')}</button>
    <button type="button" data-point-type="requirement">${t('Something is missing')}</button>
  </div>
  ${status === 'open' ? `<p class="muted small">${t('Close the open points below before you agree on this case.')}</p>` : ''}
  <h3>${t('Did anyone ask this?')}</h3>
  <p class="muted small">${t('Often forgotten questions. Pick one to write it down for this case.')}</p>
  <ul class="reminders">${REMINDERS.map((r, i) => `<li><button type="button" data-reminder="${i}">${t(r)}</button></li>`).join('')}</ul>
  ${pointForm(c.id, draft)}
  ${pointList(pointsOf(state, c.id), state, { showCase: false })}
  <div class="row end">
    <button type="button" data-action="prev">${t('Previous')}</button>
    <button type="button" class="primary" data-action="next">${t('Next case')}</button>
  </div>
</section>`;
}

export function pointForm(caseId, draft) {
  return `
<fieldset class="point-form">
  <legend>${caseId ? esc(t('Write it down for {id}', { id: caseId })) : t('Write down a general point')}</legend>
  <div class="point-grid">
    <label>${t('Type')}<select data-draft="type">${POINT_TYPES.map((type) => `<option value="${type}" ${draft.type === type ? 'selected' : ''}>${t(POINT_LABEL[type])}</option>`).join('')}</select></label>
    <label>${t('Who should answer')}<input data-draft="askTo" value="${esc(draft.askTo)}" placeholder="${t('Finance')}"></label>
    <label>${t('Needed by')}<input type="date" data-draft="due" value="${esc(draft.due)}"></label>
  </div>
  <label for="point-text">${t('Point')}</label>
  <textarea id="point-text" data-draft="text" rows="2" placeholder="${t('What is unclear, missing or new')}">${esc(draft.text)}</textarea>
  <div class="row"><button type="button" data-action="add-point" data-case="${esc(caseId)}">${t('Add point')}</button></div>
</fieldset>`;
}

export function pointList(points, state, { showCase = true, armed = '' } = {}) {
  if (!points.length) return '';
  return `<ul class="points">${points.map((p) => pointItem(p, state, showCase, armed)).join('')}</ul>`;
}

function pointItem(p, state, showCase, armed) {
  const c = state.cases.find((x) => x.id === p.caseId);
  const source = !showCase
    ? ''
    : c
      ? `<a href="#/${p.phase === 'review' ? 'review' : 'run'}" data-select="${esc(c.id)}">${esc(c.id)}</a> ${esc(c.title)}`
      : esc(p.caseId || t('General'));
  const phase = p.phase === 'review' ? t('Found before testing') : t('Found during testing');
  return `<li class="point ${p.done ? 'done' : ''}" aria-label="${esc(p.id)}">
    <p class="muted small"><span class="tag ${p.type}">${t(POINT_LABEL[p.type])}</span> ${[source, phase].filter(Boolean).join(' · ')}${isOverdue(p) ? ` · <b class="late">${t('Overdue')}</b>` : ''}</p>
    <p class="pre point-text">${esc(p.text)}</p>
    <div class="point-grid">
      <label>${t('Who should answer')}<input data-point="${esc(p.id)}" data-field="askTo" value="${esc(p.askTo)}"></label>
      <label>${t('Needed by')}<input type="date" data-point="${esc(p.id)}" data-field="due" value="${esc(p.due)}"></label>
      <label>${t('Answer or decision')}<input data-point="${esc(p.id)}" data-field="answer" value="${esc(p.answer)}"></label>
    </div>
    <div class="row">
      <button type="button" data-toggle-point="${esc(p.id)}">${p.done ? t('Open again') : t('Close point')}</button>
      <button type="button" class="link" data-delete-point="${esc(p.id)}">${armed === p.id ? t('Click again to delete') : t('Delete')}</button>
    </div>
  </li>`;
}

export function viewPoints(state, draft, armed) {
  const s = pointSummary(state);
  const open = state.points.filter((p) => !p.done);
  const done = state.points.filter((p) => p.done);
  return `
<section class="card">
  <div class="hero"><b>${s.open}</b><span>${t('open points. Questions nobody has answered, requirements the analysis missed, and new requests.')}</span></div>
  ${open.length ? `<div class="row"><button type="button" class="primary" data-action="copy-points">${t('Copy as text')}</button><span class="muted small">${t('Grouped by person, ready for an email or meeting notes.')}</span></div>` : ''}
</section>
${byPerson(open)
  .map(({ person, items }) => `<section class="card"><h2>${person ? esc(person) : t('Nobody assigned yet')} <span class="muted">(${items.length})</span></h2>${pointList(items, state, { armed })}</section>`)
  .join('')}
<section class="card">${pointForm('', draft)}</section>
${done.length ? `<section class="card"><h2>${t('Closed points')} <span class="muted">(${done.length})</span></h2>${pointList(done, state, { armed })}</section>` : ''}`;
}

/** What the sign-off report says about everything that came up, defects included. */
export function findingsReport(state, failed) {
  const s = pointSummary(state);
  const agreed = state.cases.filter((c) => reviewStatus(state, c.id) === 'agreed').length;
  const facts = [
    [t('Defects (failed cases)'), failed],
    [t('Missing requirements'), s.byType.requirement],
    [t('Questions'), s.byType.question],
    [t('New requests'), s.byType.request],
    [t('Cases agreed in review'), `${agreed} / ${state.cases.length}`],
    [t('Points found before testing'), `${s.beforeTest} / ${s.total}`],
  ];
  const rows = state.points
    .map((p) => `<tr><td>${esc(p.caseId || t('General'))}</td><td>${t(POINT_LABEL[p.type])}</td><td class="pre">${esc(p.text)}</td><td>${esc(p.askTo)}</td><td class="pre">${p.done ? esc(p.answer) || t('Closed') : `<b>${t('Open')}</b>${p.due ? `, ${esc(dayLabel(p.due))}` : ''}`}</td></tr>`)
    .join('');
  return `
  <h3>${t('What came up')}</h3>
  <dl class="facts findings">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
  ${rows ? `<table class="table"><thead><tr><th>${t('Case')}</th><th>${t('Type')}</th><th>${t('Point')}</th><th>${t('Who should answer')}</th><th>${t('Answer or decision')}</th></tr></thead><tbody>${rows}</tbody></table>` : ''}`;
}
