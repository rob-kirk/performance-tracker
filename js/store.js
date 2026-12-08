// Where the app keeps things on the phone.
//
// - Which profile this phone belongs to: localStorage (tiny).
// - Results: IndexedDB, the browser's on-phone database. Every result is an
//   "entry": { id, profile, item, slot, value, unit, date, createdAt, updatedAt }
//     slot  = rep count for lifts (1 = 1RM, 3 = 3RM ...), 0 for single-result items
//     value = number. Weight in lb, time in seconds, rounds+reps as rounds*1000+reps,
//             max reps as a count, distance in m (or km), height in inches.
//     date  = "YYYY-MM-DD", the day the result happened.
//     note  = optional text, e.g. the load used on a scaled WOD ("95 lb")
//     parts = Olympic Total only: { snatch, cj }
//     load  = Scaled WODs: weight used in lb (heavier load ranks higher)
//     capped = timed WODs: true if time-capped; value is then the reps completed
//     date may be null for undated results (imported from the old Keep note).
//   Entries are only ever added, corrected or removed by the person; PRs are
//   worked out from them, never stored separately.
// Google Sheet sync arrives in Stage 5.

import { DEFAULT_ITEMS } from "./catalog.js";

export const PROFILES = ["Rob", "Tawney"];
const PROFILE_KEY = "pt.profile";

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable – app still runs for this visit */
  }
}

export function getProfile() {
  const p = safeGet(PROFILE_KEY);
  return PROFILES.includes(p) ? p : null;
}

export function setProfile(name) {
  safeSet(PROFILE_KEY, PROFILES.includes(name) ? name : null);
}

export function getItems() {
  // Custom items per profile come later.
  return DEFAULT_ITEMS;
}

export function getItem(id) {
  return getItems().find((i) => i.id === id) || null;
}

// ---------- results (IndexedDB) ----------

const DB_NAME = "performance-tracker";
const DB_VERSION = 1;
let db = null;
let cache = []; // entries for the current profile
export let storageOk = true;
let changeHook = () => {}; // set by the app: start a backup after changes
export function setChangeHook(fn) {
  changeHook = fn;
}
export const allEntries = () => cache.slice();

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("entries")) {
        const s = d.createObjectStore("entries", { keyPath: "id" });
        s.createIndex("profile", "profile");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction("entries", mode);
    const store = t.objectStore("entries");
    const out = fn(store);
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// Load the current profile's entries into memory. Call at start-up and after a profile change.
export async function loadEntries() {
  cache = [];
  const profile = getProfile();
  try {
    if (!db) db = await openDb();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (!profile) return;
    cache = await tx("readonly", (s) => s.index("profile").getAll(profile));
    await migrate();
    storageOk = true;
  } catch {
    storageOk = false;
  }
}

// v0.2 stored benchmark WOD results in slot 0. From v0.3 WODs have Rx (slot 1) and Scaled (slot 2):
// move any old ones into Rx so nothing is lost.
// v0.4 merged "Vertical Jump" into "Box Jump (Vertical)": move any vertical-jump results across.
async function migrate() {
  const wodIds = new Set(getItems().filter((i) => i.category === "wods").map((i) => i.id));
  for (const e of cache.filter((e) => wodIds.has(e.item) && e.slot === 0)) {
    await updateEntry(e, { slot: 1 });
  }
  for (const e of cache.filter((e) => e.item === "vertical-jump")) {
    await updateEntry(e, { item: "box-jump" });
  }
}

export function entriesFor(itemId, slot) {
  return cache.filter((e) => e.item === itemId && (slot === undefined || e.slot === slot));
}

export async function addEntry({ item, slot, value, unit, date, note = null, parts = null, load = null, capped = false }) {
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    profile: getProfile(),
    item,
    slot,
    value,
    unit: unit || null,
    date: date || null,
    note: note || null,
    parts: parts || null,
    load: load || null,
    capped: !!capped,
    createdAt: now,
    updatedAt: now,
  };
  await tx("readwrite", (s) => s.put(entry));
  cache.push(entry);
  changeHook();
  return entry;
}

export async function updateEntry(entry, changes) {
  const updated = { ...entry, ...changes, updatedAt: new Date().toISOString() };
  await tx("readwrite", (s) => s.put(updated));
  cache = cache.map((e) => (e.id === entry.id ? updated : e));
  changeHook();
  return updated;
}

export async function deleteEntry(entry) {
  await tx("readwrite", (s) => s.delete(entry.id));
  cache = cache.filter((e) => e.id !== entry.id);
  changeHook();
}

// Bring in results from an import code (see Settings → Import).
// Skips anything already saved with the same movement, slot, value and date.
export async function importEntries(list) {
  const known = new Set(getItems().map((i) => i.id));
  let added = 0, skipped = 0;
  for (const r of list) {
    if (!known.has(r.item) || !Number.isFinite(r.value) || !Number.isInteger(r.slot)) {
      skipped++;
      continue;
    }
    const date = r.date || null;
    if (cache.some((e) => e.item === r.item && e.slot === r.slot && e.value === r.value && (e.date || null) === date &&
        !!e.capped === !!r.capped && (e.load || null) === (r.load || null))) {
      skipped++;
      continue;
    }
    await addEntry({ item: r.item, slot: r.slot, value: r.value, unit: r.unit, date, note: r.note, parts: r.parts, load: r.load, capped: r.capped });
    added++;
  }
  return { added, skipped };
}

// Bring back results from the Google Sheet backup. Adds anything this phone doesn't have (matched by id);
// never deletes or overwrites what's here.
export async function restoreEntries(list) {
  const profile = getProfile();
  const known = new Set(getItems().map((i) => i.id));
  const have = new Set(cache.map((e) => e.id));
  let added = 0;
  for (let e of list) {
    if (!e) continue;
    if (e.item === "vertical-jump") e = { ...e, item: "box-jump" }; // older backups (before v0.4)
    if (!e.id || have.has(e.id) || e.profile !== profile || !known.has(e.item) || !Number.isFinite(e.value)) continue;
    await tx("readwrite", (s) => s.put(e));
    cache.push(e);
    have.add(e.id);
    added++;
  }
  if (added) await migrate(); // e.g. restored v0.2 WOD results move into the Rx row
  return added;
}
