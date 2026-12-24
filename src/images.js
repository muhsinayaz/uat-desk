// Screenshots live in IndexedDB, which has far more room than localStorage. The session only keeps their keys.
// If IndexedDB is not available (some private windows), the picture stays inside the session as a data URL.

const urls = new Map();
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('uat-desk', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run(mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', mode);
    const request = work(tx.objectStore('images'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** Returns what the session should remember about the picture: a key, or the data URL as a fallback. */
export async function keepImage(blob) {
  const key = crypto.randomUUID();
  try {
    await run('readwrite', (store) => store.put(blob, key));
    return { key };
  } catch {
    return { dataUrl: await toDataUrl(blob) };
  }
}

export async function imageUrl(key) {
  if (!urls.has(key)) {
    const blob = await run('readonly', (store) => store.get(key)).catch(() => null);
    if (!blob) return null;
    urls.set(key, URL.createObjectURL(blob));
  }
  return urls.get(key);
}

/** Delete the pictures of the given results, except those the session still shows. Call it after a successful save. */
export async function dropImages(results, keep = { results: {} }) {
  const kept = new Set(evidenceOf(keep).map((e) => e.key));
  for (const { key } of evidenceOf({ results })) {
    if (!key || kept.has(key)) continue;
    if (urls.has(key)) URL.revokeObjectURL(urls.get(key));
    urls.delete(key);
    await run('readwrite', (store) => store.delete(key)).catch(() => {});
  }
}

/** Every screenshot entry of a session, earlier rounds included. */
export function evidenceOf(state) {
  return Object.values(state.results).flatMap((r) => [r, ...(r.history ?? [])].flatMap((x) => x.evidence ?? []));
}

/** Move data URLs (older sessions and imported files) into IndexedDB. Changes the entries in place. */
export async function moveImagesIn(state) {
  let moved = 0;
  for (const entry of evidenceOf(state)) {
    if (!entry.dataUrl) continue;
    const kept = await keepImage(await (await fetch(entry.dataUrl)).blob());
    if (!kept.key) continue;
    entry.key = kept.key;
    delete entry.dataUrl;
    moved++;
  }
  return moved;
}

/** A copy of the session with the pictures inside, for the export file, and the names of those that could not be read. */
export async function withImages(state) {
  const copy = structuredClone(state);
  const missing = [];
  for (const entry of evidenceOf(copy)) {
    if (!entry.key) continue;
    const blob = await run('readonly', (store) => store.get(entry.key)).catch(() => null);
    if (blob) entry.dataUrl = await toDataUrl(blob);
    else missing.push(entry.name);
    delete entry.key;
  }
  return { copy, missing };
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
