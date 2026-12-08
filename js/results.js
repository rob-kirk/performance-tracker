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

// Is result a better than result b? Works on whole entries because some results need more than the value:
// - Scaled WODs: the heavier load wins first (closer to Rx), then the time or score.
// - Timed WODs: any finished time beats a time-capped result; between capped results, more reps wins.
export function isBetterEntry(item, a, b) {
  if (isWod(item) && a.slot === SCALED) {
    const la = a.load || 0, lb = b.load || 0;
    if (la !== lb) return la > lb;
  }
  if (item.type === "time" && !!a.capped !== !!b.capped) return !a.capped;
  if (item.type === "time" && a.capped) return a.value > b.value;
  return isBetter(item, a.value, b.value);
}

export function sameResult(a, b) {
  const pa = a.parts || {}, pb = b.parts || {};
  return a.value === b.value && !!a.capped === !!b.capped && (a.load || null) === (b.load || null) &&
    pa.snatch === pb.snatch && pa.cj === pb.cj;
}

export function bestEntry(item, entries) {
  return entries.reduce((best, e) => (!best || isBetterEntry(item, e, best) ? e : best), null);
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

// Text for a saved result (handles time-capped results).
export function formatEntry(item, e) {
  if (item.type === "time" && e.capped) return `TC · ${trimNum(e.value)} reps`;
  return formatValue(item, e.value);
}

// The headline PR for a movement, used by the home list and the movement page's PR card.
// Lifts: the 1RM, or the lowest rep max if there's no 1RM. WODs: Rx, or Scaled if there's no Rx.
// Returns { value, suffix, date, kicker, entry } or null.
export function listSummaryEntry(item, entriesFor) {
  const pack = (entry, kicker, suffix = "") => ({ value: formatEntry(item, entry), suffix, date: entry.date || null, kicker, entry });
  if (isWod(item)) {
    const rx = bestEntry(item, entriesFor(item.id, RX));
    if (rx) return pack(rx, "Rx best");
    const sc = bestEntry(item, entriesFor(item.id, SCALED));
    return sc ? pack(sc, sc.load ? `Scaled best · ${trimNum(sc.load)} lb` : "Scaled best", " sc") : null;
  }
  if (item.type === "weight_reps") {
    const one = bestEntry(item, entriesFor(item.id, 1));
    if (one) return pack(one, "Best 1RM");
    const slots = [...new Set(entriesFor(item.id).map((e) => e.slot))].sort((a, b) => a - b);
    if (!slots.length) return null;
    return pack(bestEntry(item, entriesFor(item.id, slots[0])), `Best ${slots[0]}RM`, ` · ${slots[0]}RM`);
  }
  const best = bestEntry(item, entriesFor(item.id, 0));
  if (!best) return null;
  if (item.type === "oly_total") return pack(best, "Best total");
  return pack(best, "Personal record");
}

// What goes on the right of the home list.
export function listSummary(item, entriesFor) {
  const s = listSummaryEntry(item, entriesFor);
  return s ? s.value + s.suffix : "";
}

const num = (s) => {
  const t = String(s ?? "").trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

// Load on a scaled WOD, in lb. Returns a number, null (empty) or NaN (invalid).
export function readLoad(fields) {
  const n = num(fields.load);
  return n === 0 ? null : n;
}

// Read a row's inputs. Returns a number, null (all empty) or NaN (invalid).
// Time-capped WOD results return the reps completed.
export function readRow(item, fields) {
  if (item.type === "time" && fields.capped) {
    const n = num(fields.capreps);
    return n === null ? null : Number.isNaN(n) ? NaN : Math.floor(n);
  }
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
