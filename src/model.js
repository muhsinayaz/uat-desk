// Status rules and progress numbers. No DOM here, so this file is unit tested directly.
import { t } from './i18n.js';
import { pointSummary } from './points.js';

export const STATUSES = ['passed', 'failed', 'blocked', 'skipped', 'not-run'];

export const STATUS_LABEL = {
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
  skipped: 'Skipped',
  'not-run': 'Not run',
};

export const SEVERITIES = ['critical', 'major', 'minor', 'cosmetic'];

export function statusOf(state, id) {
  return state.results[id]?.status ?? 'not-run';
}

export function summarize(state) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const c of state.cases) counts[statusOf(state, c.id)]++;
  const total = state.cases.length;
  const executed = total - counts['not-run'];
  const decided = counts.passed + counts.failed;
  return {
    total,
    counts,
    executed,
    executedPercent: total ? round((executed / total) * 100) : 0,
    passRate: decided ? round((counts.passed / decided) * 100) : 0,
  };
}

export function byGroup(state) {
  const groups = new Map();
  for (const c of state.cases) {
    const key = c.group || 'Ungrouped';
    if (!groups.has(key)) groups.set(key, Object.fromEntries(STATUSES.map((s) => [s, 0])));
    groups.get(key)[statusOf(state, c.id)]++;
  }
  return [...groups].map(([group, counts]) => ({ group, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) }));
}

/** Failed and blocked cases with a defect note, most severe first. */
export function openDefects(state) {
  const rank = (s) => {
    const i = SEVERITIES.indexOf(s);
    return i < 0 ? SEVERITIES.length : i;
  };
  return state.cases
    .filter((c) => ['failed', 'blocked'].includes(statusOf(state, c.id)))
    .map((c) => ({ case: c, result: state.results[c.id] }))
    .sort((a, b) => rank(a.result.severity) - rank(b.result.severity) || a.case.id.localeCompare(b.case.id));
}

/**
 * A suggested sign-off decision. The person signing decides; this is only a starting point.
 * An open critical defect, a defect without a severity or an unexecuted case means "No-go".
 * Skipped cases were not checked, and open questions or missing requirements were not settled, so they need a condition.
 */
export function suggestDecision(state) {
  const s = summarize(state);
  if (s.total === 0) return { decision: null, reason: t('No test cases yet.') };
  const defects = openDefects(state);
  const critical = defects.filter((d) => d.result.severity === 'critical').length;
  if (critical > 0) return { decision: 'no-go', reason: t(critical > 1 ? '{n} critical defects are open.' : '{n} critical defect is open.', { n: critical }) };
  if (s.counts['not-run'] > 0) return { decision: 'no-go', reason: t(s.counts['not-run'] > 1 ? '{n} cases have not been run.' : '{n} case has not been run.', { n: s.counts['not-run'] }) };
  const unrated = defects.filter((d) => !d.result.severity).length;
  if (unrated > 0) return { decision: 'no-go', reason: t(unrated > 1 ? '{n} failed or blocked cases have no severity yet.' : '{n} failed or blocked case has no severity yet.', { n: unrated }) };
  if (defects.length > 0) return { decision: 'go-with-conditions', reason: t(defects.length > 1 ? '{n} non-critical defects are open.' : '{n} non-critical defect is open.', { n: defects.length }) };
  if (s.counts.skipped > 0) return { decision: 'go-with-conditions', reason: t(s.counts.skipped > 1 ? '{n} cases were skipped.' : '{n} case was skipped.', { n: s.counts.skipped }) };
  const { blocking } = pointSummary(state);
  if (blocking > 0) return { decision: 'go-with-conditions', reason: t(blocking > 1 ? '{n} questions or missing requirements are still open.' : '{n} question or missing requirement is still open.', { n: blocking }) };
  return { decision: 'go', reason: t('All cases were run and none is failed or blocked.') };
}

export const DECISION_LABEL = {
  go: 'Go',
  'go-with-conditions': 'Go with conditions',
  'no-go': 'No-go',
};

const needsRetest = (state, id) => ['failed', 'blocked'].includes(statusOf(state, id));

export function retestCount(state) {
  return state.cases.filter((c) => needsRetest(state, c.id)).length;
}

export const hasWork = (r) => Boolean(r?.status || r?.actual || r?.defect || r?.severity || r?.evidence?.length);

/**
 * Change the result of a case. Every change carries its round and time, so that merging files can tell which copy is
 * newer. That includes clearing a result: what remains then is an entry without a status.
 */
export function record(state, id, patch) {
  const current = state.results[id] ?? {};
  state.results[id] = { ...current, ...patch, round: patch.round ?? current.round ?? state.round ?? 1, changed: new Date().toISOString() };
}

/** A result from an earlier round that still counts. It is read-only until the case is tested again. */
export function isCarried(state, id) {
  const r = state.results[id];
  return Boolean(r?.status) && (r.round ?? 1) < (state.round ?? 1);
}

/** Set or clear (status undefined) the result. A result from an earlier round goes to the history first. */
export function setResult(state, id, status) {
  const round = state.round ?? 1;
  const { history = [], ...current } = state.results[id] ?? {};
  const earlier = current.status && (current.round ?? 1) < round;
  const { status: _s, by, at: _a, ...rest } = earlier ? { by: current.by } : current;
  state.results[id] = { ...rest, history: earlier ? [...history, { ...current, round: current.round ?? 1 }] : history };
  record(state, id, status ? { status, round, by: state.tester || by || '', at: new Date().toISOString() } : { round });
}

/** Start the next round: failed and blocked cases go back to not run, and what was recorded stays as history. */
export function startRound(state) {
  const retest = state.cases.filter((c) => needsRetest(state, c.id));
  state.round = (state.round ?? 1) + 1;
  for (const c of retest) setResult(state, c.id, undefined);
}

/** A round can be taken back as long as nothing was written or attached in it. */
export function canUndoRound(state) {
  const round = state.round ?? 1;
  return round > 1 && !Object.values(state.results).some((r) => r.round === round && hasWork(r));
}

export function undoRound(state) {
  if (!canUndoRound(state)) return;
  const previous = state.round - 1;
  for (const [id, r] of Object.entries(state.results)) {
    if (r.round !== state.round) continue;
    const last = r.history?.at(-1);
    if (last) state.results[id] = { ...last, history: r.history.slice(0, -1) };
    else delete state.results[id];
  }
  state.round = previous;
}

/**
 * Replace the cases with a corrected sheet. A case whose title, steps and expected result did not change keeps its
 * result, its agreement and its tester. `lost` has the recorded results that would go.
 */
export function replaceCases(state, cases) {
  const before = new Map(state.cases.map((c) => [c.id, c]));
  const same = (c) => ['title', 'steps', 'expected'].every((k) => before.get(c.id)?.[k] === c[k]);
  const kept = new Set(cases.filter(same).map((c) => c.id));
  const pick = (entries) => Object.fromEntries(Object.entries(entries).filter(([id]) => kept.has(id)));
  const results = pick(state.results);
  return {
    lost: Object.entries(state.results).filter(([id, r]) => !kept.has(id) && before.has(id) && (hasWork(r) || r.history?.length)).map(([, r]) => r),
    next: {
      cases: cases.map((c) => (c.tester || !before.has(c.id) ? c : { ...c, tester: before.get(c.id).tester })),
      results,
      review: pick(state.review),
      round: Object.keys(results).length ? (state.round ?? 1) : 1,
    },
  };
}

/** Everything a signature stands for. When it changes, the signature no longer applies. */
function signedScope(state) {
  return JSON.stringify([
    state.session.name, state.session.system, state.session.build, state.round ?? 1,
    state.cases.map((c) => [c.id, c.title, statusOf(state, c.id), ...['severity', 'defect', 'actual'].map((k) => state.results[c.id]?.[k] ?? '')]),
    (state.points ?? []).map((p) => [p.id, p.type, Boolean(p.done)]),
  ]);
}

const isSigned = (so) => Boolean(so.decision || so.name || so.date);

/** Remember what the decision and the signature were based on. */
export function markSigned(state) {
  state.signoff.basis = isSigned(state.signoff) ? signedScope(state) : '';
}

/** After a change in the results, set the old decision aside: the new results need a new one. */
export function checkSignature(state) {
  const so = state.signoff;
  if (!isSigned(so)) return;
  if (!so.basis) return markSigned(state);
  if (so.basis === signedScope(state)) return;
  state.signoff = { decision: '', conditions: so.conditions, name: '', role: '', date: '', previous: so.decision ? { decision: so.decision, name: so.name, date: so.date } : so.previous };
}

/** What happened in each round, first round first. */
export function rounds(state) {
  const known = new Set(state.cases.map((c) => c.id));
  const all = Object.entries(state.results)
    .filter(([id]) => known.has(id))
    .flatMap(([, r]) => [r, ...(r.history ?? [])])
    .filter((r) => r.status);
  return Array.from({ length: state.round ?? 1 }, (_, i) => {
    const inRound = all.filter((r) => (r.round ?? 1) === i + 1);
    const days = inRound.map((r) => r.at).filter(Boolean).sort();
    return {
      round: i + 1,
      total: inRound.length,
      counts: Object.fromEntries(STATUSES.map((s) => [s, inRound.filter((r) => r.status === s).length])),
      from: days[0] ?? '',
      to: days.at(-1) ?? '',
    };
  });
}

/** One line per earlier round of a case, for the case screen and the export. */
export function historyLines(result) {
  return (result?.history ?? []).map((h) =>
    [t('Round {n}: {status}', { n: h.round, status: t(STATUS_LABEL[h.status]) }), h.defect, h.actual].filter(Boolean).join(' - '),
  );
}

export function resultRows(state) {
  const header = ['Id', 'Title', 'Group', 'Criteria', 'Status', 'Actual result', 'Severity', 'Defect', 'Tester', 'Executed at', 'Round', 'Earlier rounds'].map((h) => t(h));
  const rows = state.cases.map((c) => {
    const r = state.results[c.id] ?? {};
    return [c.id, c.title, c.group, c.criteria, t(STATUS_LABEL[statusOf(state, c.id)]), r.actual ?? '', t(r.severity ?? ''), r.defect ?? '', r.by ?? '', r.at ?? '', r.status ? (r.round ?? 1) : '', historyLines(r).join('\n')];
  });
  return [header, ...rows];
}

function round(n) {
  return Math.round(n * 10) / 10;
}
