import { t } from './i18n.js';
import { DECISION_LABEL, SEVERITIES, STATUSES, checkSignature } from './model.js';
import { POINT_TYPES } from './points.js';

// Each session is one object in localStorage, saved after every change. Screenshots are kept apart, see images.js.
const PREFIX = 'uat-desk:session:';
const CURRENT = 'uat-desk:current';
// Before there were several sessions, the only one lived here.
const LEGACY = 'uat-desk:v1';

export const sessionKey = (id) => PREFIX + id;

export function emptyState() {
  return {
    version: 1,
    // Files of one session carry the same id, so results of another release or project are not merged into it.
    shareId: crypto.randomUUID(),
    session: { name: '', system: '', build: '', createdAt: new Date().toISOString() },
    tester: '',
    cases: [],
    // Test round. Results of earlier rounds move to `history` of the case result.
    round: 1,
    results: {},
    // Case id -> 'agreed', set while going through the cases with the stakeholders.
    review: {},
    points: [],
    // Keys of deleted points, so that merging an old file does not bring them back.
    removedPoints: [],
    signoff: { decision: '', conditions: '', name: '', role: '', date: '' },
  };
}

export function load(id) {
  try {
    const raw = localStorage.getItem(sessionKey(id));
    return raw ? upgrade({ ...emptyState(), ...JSON.parse(raw) }) : null;
  } catch {
    return null;
  }
}

/** Fill in what earlier versions did not record, before anything can be edited. */
function upgrade(state) {
  for (const r of Object.values(state.results)) if (!r.status && r.history?.length && !r.round) r.round = state.round;
  // Ties a signature without a recorded basis to the results as they are now.
  checkSignature(state);
  return state;
}

/** The session this tab had open, else the last one used, else a new one. */
export function openLast() {
  try {
    const legacy = localStorage.getItem(LEGACY);
    if (legacy) {
      const id = crypto.randomUUID();
      // Remove first: a nearly full storage cannot hold both. Put it back if the new place does not work.
      localStorage.removeItem(LEGACY);
      try {
        localStorage.setItem(sessionKey(id), legacy);
        localStorage.setItem(CURRENT, id);
      } catch (error) {
        localStorage.setItem(LEGACY, legacy);
        throw error;
      }
    }
    for (const id of [sessionStorage.getItem(CURRENT), localStorage.getItem(CURRENT), listSessions()[0]?.id]) {
      const state = id && load(id);
      if (state) return { id, state };
    }
  } catch {
    // Storage is blocked: work in memory, the first save tells the user.
  }
  return { id: crypto.randomUUID(), state: emptyState() };
}

/** Returns an error message when the browser refuses to store more. */
export function save(id, state) {
  try {
    state.updatedAt = new Date().toISOString();
    localStorage.setItem(sessionKey(id), JSON.stringify(state));
    sessionStorage.setItem(CURRENT, id);
    localStorage.setItem(CURRENT, id);
    return null;
  } catch (error) {
    return error && error.name === 'QuotaExceededError'
      ? t('The browser storage is full. Export a session you no longer need and delete it.')
      : t('The session could not be saved in this browser.');
  }
}

export function listSessions() {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => ({ id: key.slice(PREFIX.length), state: load(key.slice(PREFIX.length)) }))
    .filter((s) => s.state)
    .sort((a, b) => String(b.state.updatedAt ?? '').localeCompare(String(a.state.updatedAt ?? '')));
}

export function remove(id) {
  localStorage.removeItem(sessionKey(id));
}

export function isEmpty(state) {
  return !state.cases.length && !state.points.length && !state.session.name && !state.session.system && !state.session.build;
}

const text = (v) => (typeof v === 'string' ? v : '');
const fields = (from, names) => Object.fromEntries(names.map((k) => [k, text(from?.[k])]));
const roundOf = (v) => (Number.isInteger(v) && v > 0 ? v : 1);

function cleanResult(r) {
  if (r?.status !== undefined && !STATUSES.includes(r.status)) throw new Error(t('This file has a result with an unknown status.'));
  const severity = text(r?.severity).trim().toLowerCase();
  const clean = {
    ...fields(r, ['actual', 'defect', 'by', 'at', 'changed']),
    severity: SEVERITIES.includes(severity) ? severity : '',
    round: roundOf(r?.round),
    // Only pictures that travel inside the file; anything else is dropped.
    evidence: (Array.isArray(r?.evidence) ? r.evidence : []).filter((e) => text(e?.dataUrl).startsWith('data:image/')).map((e) => ({ name: text(e.name), dataUrl: e.dataUrl })),
  };
  if (!clean.changed) clean.changed = clean.at;
  return r?.status && r.status !== 'not-run' ? { ...clean, status: r.status } : clean;
}

/**
 * A session file can come from anyone and may have been edited by hand. Build the session from known fields only,
 * each with the type the app expects, so nothing else reaches the page or the storage.
 */
export function validateImported(data) {
  const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  if (!isObject(data) || !Array.isArray(data.cases) || !isObject(data.results) || data.cases.some((c) => !text(c?.id) || !text(c?.title))) {
    throw new Error(t('This file is not a UAT Desk session export.'));
  }
  // Files exported before the review step have no points.
  const points = data.points ?? [];
  if (!Array.isArray(points) || points.some((p) => !/^P-\d+$/.test(p?.id) || !POINT_TYPES.includes(p.type))) throw new Error(t('This file has a point the app cannot read.'));
  const empty = emptyState();
  const signoff = (so) => ({ ...fields(so, ['conditions', 'name', 'role', 'date', 'basis']), decision: Object.hasOwn(DECISION_LABEL, text(so?.decision)) ? so.decision : '' });
  const state = {
    ...empty,
    shareId: text(data.shareId),
    session: { ...empty.session, ...fields(data.session, ['name', 'system', 'build']) },
    tester: text(data.tester),
    round: roundOf(data.round),
    cases: data.cases.map((c) => fields(c, ['id', 'title', 'steps', 'expected', 'group', 'criteria', 'priority', 'tester'])),
    results: Object.fromEntries(Object.entries(data.results).filter(([, r]) => isObject(r)).map(([id, r]) => [id, { ...cleanResult(r), history: (Array.isArray(r.history) ? r.history : []).map(cleanResult).filter((h) => h.status) }])),
    review: Object.fromEntries(Object.entries(data.review ?? {}).filter(([, v]) => v === 'agreed')),
    points: points.map((p) => ({ id: p.id, type: p.type, phase: p.phase === 'review' ? 'review' : 'test', done: p.done === true, ...fields(p, ['uid', 'caseId', 'text', 'askTo', 'due', 'answer', 'by', 'at', 'changed']) })),
    removedPoints: (Array.isArray(data.removedPoints) ? data.removedPoints : []).filter((k) => typeof k === 'string'),
    signoff: signoff(data.signoff),
  };
  if (data.signoff?.previous) state.signoff.previous = signoff(data.signoff.previous);
  return upgrade(state);
}
