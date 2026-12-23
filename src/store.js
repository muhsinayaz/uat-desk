import { STATUSES } from './model.js';

// The whole session lives in one object, saved to localStorage after every change.
const KEY = 'uat-desk:v1';

export function emptyState() {
  return {
    version: 1,
    session: { name: '', system: '', build: '', createdAt: new Date().toISOString() },
    tester: '',
    cases: [],
    results: {},
    signoff: { decision: '', conditions: '', name: '', role: '', date: '' },
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    return emptyState();
  }
}

/** Returns an error message when the browser refuses to store more (usually too many screenshots). */
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return null;
  } catch (error) {
    return error && error.name === 'QuotaExceededError'
      ? 'The browser storage is full. Remove some screenshots or export the session and start a new one.'
      : 'The session could not be saved in this browser.';
  }
}

export function validateImported(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.cases) || !data.results || typeof data.results !== 'object') {
    throw new Error('This file is not a UAT Desk session export.');
  }
  // The status ends up in markup, so only known values may pass.
  for (const r of Object.values(data.results)) {
    if (r?.status !== undefined && !STATUSES.includes(r.status)) throw new Error('This file has a result with an unknown status.');
  }
  return { ...emptyState(), ...data };
}
