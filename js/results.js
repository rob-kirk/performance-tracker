// Working with result values: what counts as better, how to show them, how to read them from inputs.

import { RESULT_TYPES } from "./catalog.js";

export const LIFT_REPS = Array.from({ length: 15 }, (_, i) => i + 1); // 1RM … 15RM

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso) {
  if (!iso) return "";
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
    default:
      return trimNum(value);
  }
}

// What goes on the right of the home list. Lifts show the 1RM.
export function listSummary(item, entriesFor) {
  const slot = item.type === "weight_reps" ? 1 : 0;
  const best = bestEntry(item, entriesFor(item.id, slot));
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
