// Points: what comes up while people go through the cases, before or during testing, and is not a defect.
// A question nobody asked yet, a requirement the analysis missed, or a new idea. No DOM here.
import { t } from './i18n.js';

export const POINT_TYPES = ['question', 'requirement', 'request'];

export const POINT_LABEL = {
  question: 'Question',
  requirement: 'Missing requirement',
  request: 'New request',
};

export const REVIEW_STATUSES = ['pending', 'open', 'agreed'];

export const REVIEW_LABEL = {
  pending: 'Not reviewed',
  open: 'Has open points',
  agreed: 'Agreed',
};

/** Questions that are often left out of an analysis. Shown next to every case during the review. */
export const REMINDERS = [
  'Who must not be able to see or do this?',
  'What happens if the person who decides is away?',
  'What if it is changed, cancelled or withdrawn halfway?',
  'What happens exactly at the limit, just below it and just above it?',
  'What if the information is missing or wrong?',
  'Who needs to be told, and when?',
  'What if the same thing is entered twice?',
  'What happens to the records that already exist?',
  'Who will need a report or the history of this later?',
  'Which exceptions are handled by phone or email today?',
  'Which team is affected but not in this meeting?',
];

/** Open questions and missing requirements hold a case back; a new request does not. */
export function isBlocking(point) {
  return !point.done && point.type !== 'request';
}

export function pointsOf(state, caseId) {
  return (state.points ?? []).filter((p) => p.caseId === caseId);
}

export function reviewStatus(state, caseId) {
  if (pointsOf(state, caseId).some((p) => p.phase === 'review' && isBlocking(p))) return 'open';
  return state.review?.[caseId] === 'agreed' ? 'agreed' : 'pending';
}

export function addPoint(state, { caseId = '', phase, type, text, askTo = '', due = '' }) {
  const last = state.points.reduce((max, p) => Math.max(max, Number(p.id.slice(2)) || 0), 0);
  const point = { id: `P-${last + 1}`, uid: crypto.randomUUID(), caseId, phase, type, text: text.trim(), askTo: askTo.trim(), due, answer: '', done: false, by: state.tester, at: new Date().toISOString() };
  state.points.push(point);
  // The case was agreed without this point, so it has to be looked at again.
  if (phase === 'review' && isBlocking(point)) delete state.review[caseId];
  return point;
}

/** The same point in two files: ids are given per file, so they cannot tell. Holds no text, it outlives the point. */
export const pointKey = (point) => point.uid || `${point.at}|${point.caseId}`;

export function editPoint(state, id, patch) {
  Object.assign(state.points.find((p) => p.id === id), patch, { changed: new Date().toISOString() });
}

export function removePoint(state, id) {
  const point = state.points.find((p) => p.id === id);
  state.points = state.points.filter((p) => p !== point);
  state.removedPoints = [...(state.removedPoints ?? []), pointKey(point)];
}

export function pointSummary(state) {
  const points = state.points ?? [];
  const byType = Object.fromEntries(POINT_TYPES.map((type) => [type, points.filter((p) => p.type === type).length]));
  return {
    total: points.length,
    open: points.filter((p) => !p.done).length,
    blocking: points.filter(isBlocking).length,
    beforeTest: points.filter((p) => p.phase === 'review').length,
    byType,
  };
}

/** Group by the person to ask. People keep the order they came up in; points with nobody to ask come first. */
export function byPerson(points) {
  const groups = new Map();
  if (points.some((p) => !p.askTo.trim())) groups.set('', []);
  for (const p of points) {
    const person = p.askTo.trim();
    if (!groups.has(person)) groups.set(person, []);
    groups.get(person).push(p);
  }
  return [...groups].map(([person, items]) => ({ person, items }));
}

export function isOverdue(point, today = localDay()) {
  return Boolean(!point.done && point.due && point.due < today);
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Open points as plain text, ready to paste into an email or meeting notes. */
export function pointsText(state, formatDay = (day) => day) {
  return byPerson(state.points.filter((p) => !p.done))
    .map(({ person, items }) => {
      const lines = items.map((p) => {
        const source = p.caseId && `${p.caseId} ${state.cases.find((c) => c.id === p.caseId)?.title ?? ''}`.trim();
        const extra = [source, p.due && t('by {day}', { day: formatDay(p.due) })].filter(Boolean).join(', ');
        return `- ${t(POINT_LABEL[p.type])}: ${p.text}${extra ? ` (${extra})` : ''}`;
      });
      return [person || t('Nobody assigned yet'), ...lines].join('\n');
    })
    .join('\n\n');
}
