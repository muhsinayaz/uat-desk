// Status rules and progress numbers. No DOM here, so this file is unit tested directly.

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
 * Skipped cases were not checked, so they need a condition.
 */
export function suggestDecision(state) {
  const s = summarize(state);
  if (s.total === 0) return { decision: null, reason: 'No test cases yet.' };
  const defects = openDefects(state);
  const critical = defects.filter((d) => d.result.severity === 'critical').length;
  if (critical > 0) return { decision: 'no-go', reason: `${critical} critical defect${critical > 1 ? 's are' : ' is'} open.` };
  if (s.counts['not-run'] > 0) return { decision: 'no-go', reason: `${s.counts['not-run']} case${s.counts['not-run'] > 1 ? 's have' : ' has'} not been run.` };
  const unrated = defects.filter((d) => !d.result.severity).length;
  if (unrated > 0) return { decision: 'no-go', reason: `${unrated} failed or blocked case${unrated > 1 ? 's have' : ' has'} no severity yet.` };
  if (defects.length > 0) return { decision: 'go-with-conditions', reason: `${defects.length} non-critical defect${defects.length > 1 ? 's are' : ' is'} open.` };
  if (s.counts.skipped > 0) return { decision: 'go-with-conditions', reason: `${s.counts.skipped} case${s.counts.skipped > 1 ? 's were' : ' was'} skipped.` };
  return { decision: 'go', reason: 'All cases were run and none is failed or blocked.' };
}

export const DECISION_LABEL = {
  go: 'Go',
  'go-with-conditions': 'Go with conditions',
  'no-go': 'No-go',
};

export function resultRows(state) {
  const header = ['Id', 'Title', 'Group', 'Criteria', 'Status', 'Actual result', 'Severity', 'Defect', 'Tester', 'Executed at'];
  const rows = state.cases.map((c) => {
    const r = state.results[c.id] ?? {};
    return [c.id, c.title, c.group, c.criteria, STATUS_LABEL[statusOf(state, c.id)], r.actual ?? '', r.severity ?? '', r.defect ?? '', r.by ?? '', r.at ?? ''];
  });
  return [header, ...rows];
}

function round(n) {
  return Math.round(n * 10) / 10;
}
