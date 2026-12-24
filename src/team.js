// Several testers, no server: the lead hands out a file per tester and merges the files that come back. No DOM here.
import { t } from './i18n.js';
import { STATUS_LABEL, hasWork } from './model.js';
import { pointKey } from './points.js';

/** Testers named on the cases, with how many cases each has. */
export function testers(state) {
  const names = new Map();
  for (const c of state.cases) {
    const name = c.tester.trim();
    if (name) names.set(name, (names.get(name) ?? 0) + 1);
  }
  return [...names].map(([name, count]) => ({ name, count }));
}

/** The tester all cases of a group share, or null when they differ. */
export function groupTester(state, group) {
  const names = new Set(state.cases.filter((c) => (c.group || 'Ungrouped') === group).map((c) => c.tester.trim()));
  return names.size === 1 ? [...names][0] : null;
}

export function assignGroup(state, group, tester) {
  for (const c of state.cases) if ((c.group || 'Ungrouped') === group) c.tester = tester.trim();
}

/** A session with one tester's cases, and only the results and points that belong to them. */
export function partFor(state, tester) {
  const cases = state.cases.filter((c) => c.tester.trim() === tester);
  const ids = new Set(cases.map((c) => c.id));
  const own = (entries) => Object.fromEntries(Object.entries(entries).filter(([id]) => ids.has(id)));
  return {
    ...state,
    tester,
    cases,
    results: own(state.results),
    review: own(state.review),
    points: state.points.filter((p) => ids.has(p.caseId)),
    signoff: { decision: '', conditions: '', name: '', role: '', date: '' },
  };
}

/** Positive when a is newer: a later round first, then a later change. */
function compare(a, b) {
  const [roundA, roundB] = [a.round ?? 1, b.round ?? 1];
  if (roundA !== roundB) return roundA - roundB;
  return (a.changed ?? a.at ?? '').localeCompare(b.changed ?? b.at ?? '');
}

/**
 * Bring a returned file into the session. For each case the newer entry wins, a cleared result included, so merging
 * the same file twice, or an old copy after a new one, changes nothing. A result from an earlier round never
 * replaces a case that waits for its retest. Files of another session are refused, and a case is the same only if its
 * title, steps and expected result match as well: a pass counts only for what was really tested.
 */
export function mergeInto(state, incoming) {
  const mine = new Map(state.cases.map((c) => [c.id, c]));
  const foreign = Boolean(incoming.shareId && state.shareId && incoming.shareId !== state.shareId);
  const same = (c) => ['title', 'steps', 'expected'].every((k) => mine.get(c.id)?.[k] === c[k]);
  const matched = new Set(foreign ? [] : incoming.cases.filter(same).map((c) => c.id));
  const summary = { matched: matched.size, updated: 0, points: 0, older: 0, unknown: incoming.cases.length - matched.size };
  if (!matched.size) return summary;

  for (const id of matched) {
    const theirs = incoming.results[id];
    const ours = state.results[id];
    // A cleared result comes along too, with its time: an older file may still bring the result it cleared.
    if (!theirs || (!ours && !hasWork(theirs) && !theirs.changed)) continue;
    const order = ours ? compare(theirs, ours) : 1;
    if (order < 0 && hasWork(theirs)) summary.older++;
    // Just waiting for a round this session has not started (or has taken back): nothing was tested yet.
    if (order <= 0 || (!hasWork(theirs) && (theirs.round ?? 1) > (ours?.round ?? state.round ?? 1))) continue;
    if (hasWork(theirs) || hasWork(ours)) summary.updated++;
    state.results[id] = theirs;
    state.round = Math.max(state.round ?? 1, theirs.round ?? 1);
  }

  const known = new Map(state.points.map((p) => [pointKey(p), p]));
  const removed = new Set(state.removedPoints ?? []);
  let last = state.points.reduce((max, p) => Math.max(max, Number(p.id.slice(2)) || 0), 0);
  for (const p of incoming.points) {
    if ((p.caseId && !matched.has(p.caseId)) || removed.has(pointKey(p))) continue;
    const own = known.get(pointKey(p));
    if (!own) state.points.push({ ...p, id: `P-${++last}` });
    else if ((p.changed || p.at) > (own.changed || own.at)) Object.assign(own, p, { id: own.id });
    else continue;
    summary.points++;
  }
  return summary;
}

/** A failed or blocked case as text for an issue tracker, an email or a chat. */
export function defectText(state, c) {
  const r = state.results[c.id] ?? {};
  const part = (label, value) => (value ? `${t(label)}:\n${value}` : '');
  const facts = [
    [t('Status'), t(STATUS_LABEL[r.status])],
    [t('Severity'), r.severity ? t(r.severity) : ''],
    [t('Defect or blocker'), r.defect],
    [t('System'), state.session.system],
    [t('Build'), state.session.build],
    [t('Round'), String(r.round ?? 1)],
    [t('Tester'), r.by],
    [t('Criteria'), c.criteria],
  ];
  return [
    `[${c.id}] ${c.title}`,
    part('Steps', c.steps),
    part('Expected result', c.expected),
    part('Actual result', r.actual),
    facts.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n'),
  ].filter(Boolean).join('\n\n');
}
