// Where the app keeps things on the phone.
// Stage 1 only stores which profile this phone belongs to.
// Results (Stage 2) will live in IndexedDB; Google Sheet sync arrives in Stage 5.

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
    /* storage unavailable (e.g. private browsing) – app still runs for this visit */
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
  // Custom items per profile come in Stage 3.
  return DEFAULT_ITEMS;
}

export function getItem(id) {
  return getItems().find((i) => i.id === id) || null;
}
