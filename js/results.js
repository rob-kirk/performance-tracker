// Working with result values: what counts as better, how to show them, how to read them from inputs.

import { RESULT_TYPES } from "./catalog.js";

export const LIFT_REPS = Array.from({ length: 15 }, (_, i) => i + 1); // 1RM … 15RM (more appear if saved)
export const RX = 1;
export const SCALED = 2;

export const isWod = (item) => item.category === "wods";

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso) {
  if (!iso) return ""; // undated (e.g. imported from the old Keep note)
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function isBetter(item, a, b) {
  return RESULT_TYPES[item.type].better === "lower" ? a < b : a > b;
}

export function bestEntry(item, entries) {
  return entries.reduce((best, e) => (!best || isBetter(item, e.value, best.value) ? e : best), null);
}

function trimNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export function formatTime(totalSeconds) {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function splitRounds(value) {
  return { rounds: Math.floor(value / 1000), reps: value % 1000 };
}

// Short text for the list and summaries.
export function formatValue(item, value) {
  switch (item.type) {
    case "weight_reps":
      return `${trimNum(value)} lb`;
    case "max_reps":
      return `${trimNum(value)} reps`;
    case "time":
      return formatTime(value);
    case "rounds_reps": {
      const { rounds, reps } = splitRounds(value);
      return reps ? `${rounds} rds + ${reps}` : `${rounds} rds`;
    }
    case "distance":
      return `${trimNum(value)} ${item.unit || "m"}`;
    case "height":
      return `${trimNum(value)} ${item.unit || "in"}`;
    case "oly_total":
      return `${trimNum(value)} lb`;
    default:
      return trimNum(value);
  }
}

// What goes on the right of the home list. Lifts show the 1RM; WODs show Rx, or Scaled if there's no Rx.
export function listSummary(item, entriesFor) {
  if (isWod(item)) {
    const rx = bestEntry(item, entriesFor(item.id, RX));
    if (rx) return formatValue(item, rx.value);
    const sc = bestEntry(item, entriesFor(item.id, SCALED));
    return sc ? `${formatValue(item, sc.value)} sc` : "";
  }
  if (item.type === "weight_reps") {
    const one = bestEntry(item, entriesFor(item.id, 1));
    if (one) return formatValue(item, one.value);
    // No 1RM yet: show the lowest rep max there is, e.g. "235 lb · 5RM".
    const slots = [...new Set(entriesFor(item.id).map((e) => e.slot))].sort((a, b) => a - b);
    if (!slots.length) return "";
    const b = bestEntry(item, entriesFor(item.id, slots[0]));
    return `${formatValue(item, b.value)} · ${slots[0]}RM`;
  }
  const best = bestEntry(item, entriesFor(item.id, 0));
  return best ? formatValue(item, best.value) : "";
}

const num = (s) => {
  const t = String(s ?? "").trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

// Read a row's inputs. Returns a number, null (all empty) or NaN (invalid).
export function readRow(item, fields) {
  switch (item.type) {
    case "time": {
      const m = num(fields.min), s = num(fields.sec);
      if (m === null && s === null) return null;
      if (Number.isNaN(m) || Number.isNaN(s) || (s ?? 0) >= 60) return NaN;
      const total = (m ?? 0) * 60 + (s ?? 0);
      return total > 0 ? Math.round(total) : NaN;
    }
    case "rounds_reps": {
      const r = num(fields.rounds), x = num(fields.reps);
      if (r === null && x === null) return null;
      if (Number.isNaN(r) || Number.isNaN(x) || (x ?? 0) >= 1000) return NaN;
      return Math.floor(r ?? 0) * 1000 + Math.floor(x ?? 0);
    }
    case "oly_total": {
      const a = num(fields.snatch), b = num(fields.cj);
      if (a === null && b === null) return null;
      if (!a || !b || Number.isNaN(a) || Number.isNaN(b)) return NaN; // need both lifts
      return a + b;
    }
    case "max_reps": {
      const n = num(fields.value);
      return n === null ? null : Number.isNaN(n) || n === 0 ? NaN : Math.floor(n);
    }
    default: {
      const n = num(fields.value);
      return n === null ? null : n === 0 ? NaN : n;
    }
  }
}
