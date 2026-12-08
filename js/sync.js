// Google Sheet backup.
// The phone talks to a small Google Apps Script (apps-script/Code.gs) attached to Rob's backup Sheet.
// Each profile has its own tab. A backup replaces that tab with everything on this phone.
// Settings saved on this phone only: the script's Web app URL and the household passcode.

import { getProfile, allEntries } from "./store.js";

const CFG_KEY = "pt.sync";
const STATE_KEY = "pt.syncState";

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export const getSync = () => read(CFG_KEY, null);
export const setSync = (cfg) => write(CFG_KEY, cfg);
export const syncState = () => read(STATE_KEY, { dirty: false });
const setState = (changes) => write(STATE_KEY, { ...syncState(), ...changes });

let rowBuilder = () => [];
let listener = () => {};
export function setRowBuilder(fn) {
  rowBuilder = fn;
}
export function onSyncChange(fn) {
  listener = fn;
}

async function call(cfg, action, extra = {}) {
  let res;
  try {
    res = await fetch(cfg.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // plain text avoids a browser pre-check Google can't answer
      body: JSON.stringify({ action, code: cfg.code, profile: getProfile(), ...extra }),
    });
  } catch {
    throw new Error("Couldn't reach Google. Check you're online and the Web app URL is right.");
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Google didn't answer as expected. Check the Web app URL, and that the script is deployed with access for “Anyone”.");
  }
}

export async function testConnection(cfg) {
  const r = await call(cfg, "ping");
  if (!r.ok) throw new Error(r.error || "Connection failed.");
  return r; // { existing }
}

// Back up everything on this phone. Returns { ok } or { needsConfirm, existing, incoming } or throws.
export async function pushNow({ force = false } = {}) {
  const cfg = getSync();
  if (!cfg) throw new Error("Backup isn't set up.");
  if (!force && allEntries().length === 0) return { ok: false, empty: true };
  const r = await call(cfg, "push", { rows: rowBuilder(), force });
  if (r.ok) setState({ dirty: false, lastOk: new Date().toISOString(), lastError: null, warning: null });
  else if (r.needsConfirm) setState({ warning: `The Sheet has ${r.existing} results but this phone has ${r.incoming}. Not backed up until you confirm.` });
  else setState({ lastError: r.error || "Backup failed." });
  listener();
  return r;
}

export async function pullNow() {
  const cfg = getSync();
  if (!cfg) throw new Error("Backup isn't set up.");
  const r = await call(cfg, "pull");
  if (!r.ok) throw new Error(r.error || "Couldn't read the Sheet.");
  return r.entries || [];
}

// Called after every change on this phone: back up a few seconds later, if set up and online.
let timer = null;
export function markDirty() {
  setState({ dirty: true });
  scheduleSync();
}
export function cancelSync() {
  clearTimeout(timer);
  timer = null;
}
export function scheduleSync(delay = 3000) {
  if (!getSync() || !syncState().dirty) return;
  clearTimeout(timer);
  const expectedProfile = getProfile(); // never back up one person's results after switching to another
  timer = setTimeout(async () => {
    if (getProfile() !== expectedProfile) return;
    if (navigator.onLine === false) return;
    try {
      await pushNow();
    } catch (e) {
      setState({ lastError: e.message });
      listener();
    }
  }, delay);
}

// A one-paste code to set up backup on another phone (e.g. Tawney's): the URL and passcode.
export function setupCode(cfg = getSync()) {
  return "PTSYNC:" + btoa(JSON.stringify({ url: cfg.url, code: cfg.code }));
}
// Accepts the code with line breaks, spaces or invisible characters that messaging apps sometimes add.
// Returns { url, code }, { error } if it looks like a setup code but is damaged, or null if there's no setup code.
export function parseSetupCode(text) {
  const t = String(text || "").replace(/[\s​-‍⁠﻿]+/g, "");
  const i = t.toUpperCase().indexOf("PTSYNC:");
  if (i < 0) return null;
  const run = t.slice(i + 7).match(/^[A-Za-z0-9+/=_-]*/)[0].replace(/-/g, "+").replace(/_/g, "/");
  // Words pasted straight after the code can stick to it, so try the longest piece that decodes cleanly.
  for (let n = run.length; n >= 8; n--) {
    let b64 = run.slice(0, n).replace(/=+$/, "");
    while (b64.length % 4) b64 += "=";
    try {
      const c = JSON.parse(atob(b64));
      if (c && c.url && c.code) return { url: c.url, code: c.code };
    } catch {
      /* try a shorter piece */
    }
  }
  return { error: "That setup code is incomplete or damaged. On the other phone, tap “Set up another phone” again and copy the whole code." };
}
