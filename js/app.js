import { CATEGORIES, STILL, OWN_ART } from "./catalog.js";
import {
  PROFILES, getProfile, setProfile, getItems, getItem,
  loadEntries, entriesFor, addEntry, updateEntry, deleteEntry, importEntries, storageOk,
  allEntries, restoreEntries, setChangeHook,
} from "./store.js";
import {
  getSync, setSync, syncState, setRowBuilder, onSyncChange, markDirty, scheduleSync, cancelSync,
  testConnection, pushNow, pullNow, setupCode, parseSetupCode,
} from "./sync.js";
import {
  LIFT_REPS, RX, SCALED, isWod, todayISO, formatDate, formatValue, formatEntry, formatTime, splitRounds,
  isBetterEntry, sameResult, bestEntry, listSummary, listSummaryEntry, readRow, readLoad,
} from "./results.js";

const APP_VERSION = "0.7.0";
const app = document.getElementById("app");

// ---------- helpers ----------

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

const STOPWATCH = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5 15 10M10 3h4M12 3v3"/></svg>`;

function thumb(item) {
  if (!item.img) return `<span class="thumb thumb-glyph" aria-hidden="true">${STOPWATCH}</span>`;
  const art = OWN_ART.has(item.img) ? " own-art" : "";
  return `<span class="thumb${art}" aria-hidden="true"><img src="img/moves/${esc(item.img)}-peak.webp" alt="" loading="lazy" width="44" height="44"></span>`;
}

function hero(item) {
  if (!item.img) return `<div class="hero hero-glyph" aria-hidden="true">${STOPWATCH}</div>`;
  const base = `img/moves/${esc(item.img)}`;
  const art = OWN_ART.has(item.img) ? " own-art" : "";
  if (STILL.has(item.img)) {
    return `<div class="hero${art}"><img src="${base}-peak.webp" alt="${esc(item.name)} illustration"></div>`;
  }
  return `<div class="hero animated${art}" role="img" aria-label="${esc(item.name)} illustration">
      <img src="${base}-start.webp" alt=""><img class="frame-peak" src="${base}-peak.webp" alt="">
    </div>`;
}

function header({ title, back = false, right = "" }) {
  return `
    <header class="bar">
      <div class="bar-side">${back ? `<button class="link" data-action="back" aria-label="Back">‹ Back</button>` : ""}</div>
      <h1 class="bar-title">${esc(title)}</h1>
      <div class="bar-side bar-right">${right}</div>
    </header>`;
}

// ---------- views ----------

function viewProfilePicker() {
  app.innerHTML = `
    <main class="center">
      <div class="logo" aria-hidden="true"><img src="icons/icon-192.png" alt="" width="88" height="88"></div>
      <h1 class="big">Performance Tracker</h1>
      <p class="muted">Whose phone is this?</p>
      <div class="stack">
        ${PROFILES.map((p) => `<button class="profile-card" data-action="pick-profile" data-name="${esc(p)}"><span>${esc(p)}</span><span class="chev">›</span></button>`).join("")}
      </div>
      <p class="muted small">Each phone keeps its own records. You can change this later in Settings.</p>
    </main>`;
}

// Home filters, remembered while the app is open (so Back returns to the same view).
let homeCat = "all";
let homeQuery = "";
const PILL_LABELS = { lifts: "Lifts", oly: "Oly", bodyweight: "Bodyweight", wods: "WODs", jumps: "Jumps", cardio: "Cardio", custom: "Custom" };

function homePills() {
  const used = new Set(getItems().map((i) => i.category));
  const cats = [{ id: "all", label: "All" }, ...CATEGORIES.filter((c) => used.has(c.id)).map((c) => ({ id: c.id, label: PILL_LABELS[c.id] || c.name }))];
  return cats
    .map((c) => `<button class="pill${c.id === homeCat ? " active" : ""}" data-action="pick-cat" data-cat="${esc(c.id)}" aria-pressed="${c.id === homeCat}">${esc(c.label)}</button>`)
    .join("");
}

function homeSections() {
  const q = homeQuery.trim().toLowerCase();
  const items = getItems().filter((i) => (!q || i.name.toLowerCase().includes(q)) && (homeCat === "all" || i.category === homeCat));

  const sections = CATEGORIES.map((cat) => {
    const list = items.filter((i) => i.category === cat.id);
    if (!list.length) return "";
    return `
      <section>
        <h2 class="section-title">${esc(cat.name)}</h2>
        <ul class="list">
          ${list
            .map((i) => {
              const s = listSummaryEntry(i, entriesFor);
              const best = s
                ? `<span class="best-wrap"><span class="best">${esc(s.value + s.suffix)}</span>${s.date ? `<span class="best-date">${esc(formatDate(s.date))}</span>` : ""}</span>`
                : "";
              return `
            <li><a class="row" href="#/item/${esc(i.id)}">
              <span class="row-main">${thumb(i)}<span>${esc(i.name)}</span></span>
              <span class="row-meta">${best}<span class="chev">›</span></span>
            </a></li>`;
            })
            .join("")}
        </ul>
      </section>`;
  }).join("");

  return sections || `<p class="muted center-text">Nothing matches${homeQuery ? ` “${esc(homeQuery)}”` : ""}.</p>`;
}

function viewHome() {
  const profile = getProfile();
  const installTip = isStandalone()
    ? ""
    : `<div class="tip">To install: in Safari tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</div>`;
  const storageTip = storageOk
    ? ""
    : `<div class="tip">This phone isn't letting the app save results (private browsing?). Anything you enter will be lost.</div>`;

  app.innerHTML = `
    ${header({ title: `${profile}'s PRs`, right: `<a class="link" href="#/settings">Settings</a>` })}
    <main class="content">
      ${installTip}${storageTip}
      <input id="search" class="search" type="search" placeholder="Search" autocomplete="off" value="${esc(homeQuery)}" />
      <div class="pills" id="pills" role="group" aria-label="Filter by category">${homePills()}</div>
      <div id="sections">${homeSections()}</div>
    </main>`;

  const search = document.getElementById("search");
  search.addEventListener("input", () => {
    homeQuery = search.value;
    document.getElementById("sections").innerHTML = homeSections();
  });
  const active = document.querySelector(".pill.active");
  if (active && active.scrollIntoView) active.scrollIntoView({ inline: "center", block: "nearest" });
}

// The PR card's numbers: kicker, big result and date (kept in sync after each save).
function heroStat(item) {
  const s = listSummaryEntry(item, entriesFor);
  if (!s) {
    return `<span class="kicker">Personal record</span><span class="pr-big pr-empty">—</span><span class="pr-date">Log your first result below</span>`;
  }
  const parts = s.entry.parts ? `${s.entry.parts.snatch} + ${s.entry.parts.cj}` : "";
  const sub = [parts, s.date ? formatDate(s.date) : ""].filter(Boolean).join(" · ");
  return `<span class="kicker">${esc(s.kicker)}</span><span class="pr-big">${esc(s.value)}</span>${sub ? `<span class="pr-date">${esc(sub)}</span>` : ""}`;
}

// Working weights from the current 1RM, rounded to the nearest 5 lb (lifts with a 1RM only).
// Five fit on screen; swipe sideways for the rest.
const PERCENTS = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95];
function pctStrip(item) {
  if (item.type !== "weight_reps") return "";
  const one = bestEntry(item, entriesFor(item.id, 1));
  if (!one) return "";
  return `<div class="pct-strip" aria-label="Percentages of your 1RM">${PERCENTS.map(
    (p) => `<div class="pct"><span class="pct-label">${p}%</span><span class="pct-value">${Math.round((one.value * p) / 100 / 5) * 5}</span></div>`
  ).join("")}</div>`;
}

function updateHero(item) {
  const el = document.getElementById("hero-stat");
  if (el) el.innerHTML = heroStat(item);
  const strip = document.getElementById("pct-strip");
  if (strip) {
    const old = strip.querySelector(".pct-strip");
    const x = old ? old.scrollLeft : 0; // keep the swipe position after a save
    strip.innerHTML = pctStrip(item);
    const fresh = strip.querySelector(".pct-strip");
    if (fresh) fresh.scrollLeft = x;
  }
}

function slotsFor(item) {
  if (isWod(item)) return [RX, SCALED];
  if (item.type !== "weight_reps") return [0];
  // 1RM–15RM, plus any higher rep maxes that have been saved (e.g. a 20RM)
  const saved = entriesFor(item.id).map((e) => e.slot);
  return [...new Set([...LIFT_REPS, ...saved])].filter((n) => n > 0).sort((a, b) => a - b);
}

function slotLabel(item, slot) {
  if (isWod(item)) return slot === RX ? "Rx" : "Scaled";
  switch (item.type) {
    case "weight_reps": return `${slot}RM`;
    case "max_reps": return "Max reps";
    case "time": return "Best time";
    case "rounds_reps": return "Best score";
    case "distance": return "Best distance";
    case "height": return "Best height";
    case "oly_total": return "Total";
    default: return "Best";
  }
}

function field(name, value, { mode = "decimal", placeholder = "", cls = "", label = name } = {}) {
  return `<input class="field ${cls}" name="${name}" inputmode="${mode}" enterkeyhint="done"
    autocomplete="off" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(label)}">`;
}

function rowFields(item, best, capped = !!(best && best.capped)) {
  const v = best && !!best.capped === capped ? best.value : null;
  if (item.type === "time" && capped) {
    return `${field("capreps", v ?? "", { mode: "numeric", placeholder: "reps", label: "Reps completed" })}<span class="unit">reps</span>`;
  }
  switch (item.type) {
    case "weight_reps":
      return `${field("value", v ?? "", { label: "Weight" })}<span class="unit">lb</span>`;
    case "max_reps":
      return `${field("value", v ?? "", { mode: "numeric", label: "Reps" })}<span class="unit">reps</span>`;
    case "time": {
      const t = v === null ? null : formatTime(v).split(":");
      const min = t ? String(t.length === 3 ? Number(t[0]) * 60 + Number(t[1]) : Number(t[0])) : "";
      const sec = t ? t[t.length - 1] : "";
      return `${field("min", min, { mode: "numeric", placeholder: "min", cls: "short", label: "Minutes" })}<span class="unit">:</span>${field("sec", sec, { mode: "numeric", placeholder: "sec", cls: "short", label: "Seconds" })}`;
    }
    case "rounds_reps": {
      const r = v === null ? null : splitRounds(v);
      return `${field("rounds", r ? r.rounds : "", { mode: "numeric", placeholder: "rds", cls: "short", label: "Rounds" })}<span class="unit">+</span>${field("reps", r ? r.reps : "", { mode: "numeric", placeholder: "reps", cls: "short", label: "Extra reps" })}`;
    }
    case "oly_total": {
      const p = (best && best.parts) || {};
      return `<label class="mini"><span>Snatch</span>${field("snatch", p.snatch ?? "", { cls: "short", label: "Snatch" })}</label>
        <span class="unit plus">+</span>
        <label class="mini"><span>C&amp;J</span>${field("cj", p.cj ?? "", { cls: "short", label: "Clean and jerk" })}</label>`;
    }
    default:
      return `${field("value", v ?? "")}<span class="unit">${esc(item.unit || "")}</span>`;
  }
}

function wodExtras(item, slot, best, capped) {
  if (!isWod(item)) return "";
  const load = slot === SCALED
    ? `<label class="inline-field">Load ${field("load", (best && best.load) || "", { cls: "short", label: "Load in lb" })}<span class="unit">lb</span></label>`
    : "";
  const cap = item.type === "time"
    ? `<label class="toggle"><input type="checkbox" name="capped" class="capped-toggle"${capped ? " checked" : ""}> Time-capped</label>`
    : "";
  const note = `<input class="note" name="note" type="text" enterkeyhint="done" autocomplete="off"
      value="${esc((best && best.note) || "")}" placeholder="${slot === SCALED ? "Scaling notes, e.g. jumping pull-ups" : "Notes"}" aria-label="Notes">`;
  return `${load || cap ? `<div class="result-extra">${load}${cap}</div>` : ""}${note}`;
}

// Which rows have their history open (kept while the app is open, so it survives a save).
const openHistory = new Set();
const historyKey = (item, slot) => `${item.id}|${slot}`;

function historyText(item, e) {
  let t = formatEntry(item, e);
  if (e.parts) t += ` (${e.parts.snatch} + ${e.parts.cj})`;
  if (e.load) t += ` @ ${e.load} lb`;
  return t;
}

function historyList(item, slot, entries, best) {
  const sorted = entries.slice().sort(
    (a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
  return `<ul class="history" aria-label="${esc(slotLabel(item, slot))} history">${sorted.map((e) => `
      <li class="history-item">
        <div class="history-main">
          <span class="history-value">${esc(historyText(item, e))}${e === best ? ` <span class="pr-tag">PR</span>` : ""}</span>
          <span class="history-meta">${esc(e.date ? formatDate(e.date) : "No date")}${e.note ? ` · ${esc(e.note)}` : ""}</span>
        </div>
        <button class="history-remove" data-action="history-remove" data-id="${esc(e.id)}" aria-label="Remove this result">Remove</button>
      </li>`).join("")}</ul>`;
}

function resultRow(item, slot) {
  const entries = entriesFor(item.id, slot);
  const best = bestEntry(item, entries);
  const capped = !!(best && best.capped);
  const total = item.type === "oly_total" && best ? ` · ${formatValue(item, best.value)}` : "";
  const hasHistory = entries.length > 1;
  const open = hasHistory && openHistory.has(historyKey(item, slot));
  const label = isWod(item)
    ? `<span class="badge${slot === SCALED ? " scaled" : ""}">${esc(slotLabel(item, slot))}</span>`
    : `<span>${esc(slotLabel(item, slot))}${esc(total)}</span>`;
  const date = best ? esc(formatDate(best.date)) : "";
  const labelBlock = hasHistory
    ? `<button class="result-label history-toggle" data-action="toggle-history" aria-expanded="${open}">
          ${label}
          <span class="result-date">${date ? `${date} · ` : ""}${entries.length} entries <span class="caret">${open ? "▴" : "▾"}</span></span>
        </button>`
    : `<div class="result-label">${label}<span class="result-date">${date}</span></div>`;
  return `
    <li class="result-row" data-slot="${slot}">
      <div class="result-top">
        ${labelBlock}
        <div class="result-fields">${rowFields(item, best, capped)}</div>
      </div>
      ${wodExtras(item, slot, best, capped)}
      ${open ? historyList(item, slot, entries, best) : ""}
    </li>`;
}

function rerenderRow(item, slot) {
  const row = document.querySelector(`.results[data-item="${CSS.escape(item.id)}"] .result-row[data-slot="${slot}"]`);
  if (row) row.outerHTML = resultRow(item, slot);
  updateHero(item);
}

function viewItem(id) {
  const item = getItem(id);
  if (!item) {
    location.hash = "#/";
    return;
  }
  const slots = slotsFor(item);
  let main = slots, extra = [];
  if (item.type === "weight_reps") {
    // Show the 1RM and any rep max with a result; tuck the empty ones away until needed.
    const saved = new Set(entriesFor(item.id).map((e) => e.slot));
    main = slots.filter((n) => n === 1 || saved.has(n));
    extra = slots.filter((n) => !main.includes(n));
  }
  const list = (ss, cls = "") => `<ul class="list results${cls}" data-item="${esc(item.id)}">${ss.map((slot) => resultRow(item, slot)).join("")}</ul>`;
  app.innerHTML = `
    ${header({ title: item.name, back: true })}
    <main class="content">
      <section class="hero-card">
        ${hero(item)}
        <div class="hero-stat" id="hero-stat">${heroStat(item)}</div>
      </section>
      <div id="pct-strip">${pctStrip(item)}</div>
      ${list(main, isWod(item) ? " wod-cards" : "")}
      ${extra.length
        ? `<details class="more-slots"><summary><span class="when-closed">+ Log another rep max</span><span class="when-open">Hide empty rep maxes</span></summary>${list(extra)}</details>`
        : ""}
    </main>`;
}

// ---------- saving a result ----------

let pending = Promise.resolve(); // saves run one at a time; screens wait for them

function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 2200);
}

async function saveRow(item, slot, row) {
  const fields = Object.fromEntries(
    [...row.querySelectorAll("input")].map((i) => [i.name, i.type === "checkbox" ? i.checked : i.value])
  );
  const value = readRow(item, fields);
  const load = isWod(item) && slot === SCALED ? readLoad(fields) : null;
  const capped = item.type === "time" && !!fields.capped;
  const note = (fields.note || "").trim() || null;
  const parts = item.type === "oly_total" && !Number.isNaN(value) && value !== null
    ? { snatch: Number(String(fields.snatch).replace(",", ".")), cj: Number(String(fields.cj).replace(",", ".")) }
    : null;
  const entries = entriesFor(item.id, slot);
  const best = bestEntry(item, entries);
  const label = slotLabel(item, slot);
  const today = todayISO();
  const when = (e) => (e.date ? ` (set ${formatDate(e.date)})` : "");
  let flash = false;
  const refresh = () => {
    const parent = row.parentElement;
    if (row.isConnected) {
      row.outerHTML = resultRow(item, slot);
      const fresh = parent && parent.querySelector(`.result-row[data-slot="${slot}"]`);
      if (fresh && flash) fresh.classList.add("pr-flash");
    }
    updateHero(item);
  };

  if (Number.isNaN(value) || Number.isNaN(load)) {
    toast(item.type === "oly_total" ? "Enter both the snatch and the clean & jerk" : "That doesn't look like a valid number");
    return refresh();
  }
  if (value === null) {
    if (!best) return refresh();
    if (best.date === today || confirm(`Remove your ${label} of ${formatEntry(item, best)}?`)) {
      await deleteEntry(best);
      toast(`${label} removed`);
    }
    return refresh();
  }

  const candidate = { slot, value, load, capped, parts };
  const result = { value, load, capped, parts, note };
  if (best && sameResult(candidate, best)) {
    // Same result: only the note may have changed.
    if ((best.note || null) !== note) {
      await updateEntry(best, { note });
      toast("Note saved");
    }
    return refresh();
  }

  const unit = item.unit || (item.type === "weight_reps" ? "lb" : null);
  if (!best) {
    await addEntry({ item: item.id, slot, unit, date: today, ...result });
    toast(`${label} saved`);
  } else if (best.date === today) {
    // Same day: treat it as fixing what was just typed.
    await updateEntry(best, result);
    toast(`${label} updated`);
  } else if (isBetterEntry(item, candidate, best) || !isBetterEntry(item, best, candidate)) {
    // Better, or equal in rank but different (e.g. same total, different split): keep as a new dated result.
    await addEntry({ item: item.id, slot, unit: best.unit, date: today, ...result });
    flash = isBetterEntry(item, candidate, best);
    toast(flash ? `New ${label} PR!` : `${label} saved`);
  } else {
    const alsoRemoved = entries.filter((e) => e !== best && isBetterEntry(item, e, candidate));
    const extra = alsoRemoved.length
      ? `\n\nThis also deletes ${alsoRemoved.length} older ${label} result${alsoRemoved.length > 1 ? "s" : ""} better than ${formatEntry(item, candidate)}.`
      : "";
    if (!confirm(`Your ${label} is ${formatEntry(item, best)}${when(best)}.\n\nChange it to ${formatEntry(item, candidate)}? Only do this to fix a mistake.${extra}`)) {
      return refresh();
    }
    for (const e of alsoRemoved) await deleteEntry(e);
    await updateEntry(best, result);
    toast(`${label} corrected`);
  }
  refresh();
}

// Switching "Time-capped" on or off swaps min:sec for reps (nothing is saved until you leave the row).
app.addEventListener("change", (e) => {
  if (!e.target.matches(".capped-toggle")) return;
  const row = e.target.closest(".result-row");
  const item = getItem(row.closest(".results").dataset.item);
  const best = bestEntry(item, entriesFor(item.id, Number(row.dataset.slot)));
  row.querySelector(".result-fields").innerHTML = rowFields(item, best, e.target.checked);
  row.querySelector(".result-fields input").focus();
});

// Queue a save for a row once (focusout and a flush can both ask for the same row).
const queuedRows = new WeakSet();
function queueSave(row) {
  const list = row && row.closest(".results");
  if (!list || queuedRows.has(row)) return;
  queuedRows.add(row);
  const item = getItem(list.dataset.item);
  const slot = Number(row.dataset.slot);
  pending = pending.then(() => saveRow(item, slot, row)).catch(() => toast("Couldn't save. Try again."));
}

// Save whatever is being typed right now: used when leaving a screen or the app going into the background.
function flushActiveRow() {
  const a = document.activeElement;
  const row = a && a.closest && a.closest(".results .result-row");
  if (!row) return;
  queueSave(row);
  a.blur();
}

// iPhone Safari doesn't move focus to a checkbox when it's tapped, so tapping "Time-capped" mid-edit looks like
// leaving the row. Remember taps inside a row for a moment and check again before saving.
let tappingRow = null;
let tapTimer = null;
app.addEventListener("pointerdown", (e) => {
  tappingRow = e.target.closest(".result-row");
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => (tappingRow = null), 300);
});

app.addEventListener("focusout", (e) => {
  const row = e.target.closest && e.target.closest(".result-row");
  if (!row || !row.closest(".results")) return;
  // Only act when focus has left the whole row.
  setTimeout(() => {
    if (row.contains(document.activeElement)) return;
    if (tappingRow === row) {
      // A tap inside the row (e.g. Time-capped). If focus hasn't come back to the row shortly, save anyway.
      setTimeout(() => {
        if (!row.contains(document.activeElement)) queueSave(row);
      }, 350);
      return;
    }
    queueSave(row);
  }, 0);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushActiveRow();
});
window.addEventListener("pagehide", flushActiveRow);

app.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches(".field, .note")) e.target.blur();
});

function viewSettings() {
  const profile = getProfile();
  app.innerHTML = `
    ${header({ title: "Settings", back: true })}
    <main class="content">
      <h2 class="section-title">This phone</h2>
      <ul class="list">
        <li class="row static"><span>Profile</span><span class="row-meta">${esc(profile)}</span></li>
        <li><button class="row danger-text" data-action="change-profile">Change profile…</button></li>
      </ul>
      <h2 class="section-title">Google Sheet backup</h2>
      <ul class="list">
        ${getSync()
          ? `<li class="row static"><span>Status</span><span class="row-meta" id="sync-status">${esc(syncStatusText())}</span></li>
             <li><button class="row accent-text" data-action="sync-now">Back up now</button></li>
             <li><a class="row" href="#/backup"><span>Backup settings</span><span class="chev">›</span></a></li>`
          : `<li><a class="row" href="#/backup"><span>Set up backup</span><span class="chev">›</span></a></li>`}
      </ul>
      <p class="muted small sync-detail" id="sync-detail">${esc(syncDetailText())}</p>
      <h2 class="section-title">Data</h2>
      <ul class="list">
        <li><a class="row" href="#/import"><span>Import results</span><span class="chev">›</span></a></li>
      </ul>
      <h2 class="section-title">About</h2>
      <ul class="list">
        <li class="row static"><span>Version</span><span class="row-meta">${esc(APP_VERSION)}</span></li>
        <li class="row static"><span>Installed on Home Screen</span><span class="row-meta">${isStandalone() ? "Yes" : "No"}</span></li>
        <li><a class="row" href="https://repdb.co" target="_blank" rel="noopener"><span>Exercise illustrations by RepDB (repdb.co)</span><span class="chev">›</span></a></li>
      </ul>
    </main>`;
}

// ---------- Google Sheet backup ----------

function sheetRows() {
  const order = new Map(getItems().map((i, n) => [i.id, n]));
  const catName = new Map(CATEGORIES.map((c) => [c.id, c.name]));
  const profile = getProfile();
  const entries = allEntries().filter((e) => e.profile === profile).sort(
    (a, b) => (order.get(a.item) ?? 999) - (order.get(b.item) ?? 999) || a.slot - b.slot || String(a.date || "").localeCompare(String(b.date || ""))
  );
  const bests = new Set();
  for (const key of new Set(entries.map((e) => `${e.item}|${e.slot}`))) {
    const [id, slot] = key.split("|");
    const item = getItem(id);
    const b = item && bestEntry(item, entriesFor(id, Number(slot)));
    if (b) bests.add(b.id);
  }
  const rows = [["Movement", "Category", "Record", "Result", "Date", "Current best", "Load (lb)", "Time-capped", "Snatch", "C&J", "Note", "Updated", "id", "data"]];
  for (const e of entries) {
    const item = getItem(e.item);
    if (!item) continue;
    rows.push([
      item.name, catName.get(item.category) || "", slotLabel(item, e.slot), formatEntry(item, e), e.date || "",
      bests.has(e.id) ? "Yes" : "", e.load || "", e.capped ? "Yes" : "", (e.parts && e.parts.snatch) || "", (e.parts && e.parts.cj) || "",
      e.note || "", e.updatedAt || "", e.id, JSON.stringify(e),
    ]);
  }
  return rows;
}

function syncStatusText() {
  const st = syncState();
  if (st.warning) return "Needs your OK";
  if (st.lastError) return "Last backup failed";
  if (st.dirty) return "Waiting to back up";
  if (st.lastOk) {
    const d = new Date(st.lastOk);
    const sameDay = d.toDateString() === new Date().toDateString();
    return `Backed up ${sameDay ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " "}${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  }
  return "Not backed up yet";
}

function syncDetailText() {
  const st = syncState();
  if (!getSync()) return "Keeps a copy of your results in a Google Sheet.";
  return st.warning || st.lastError || "Backs up automatically a few seconds after each change.";
}

onSyncChange(() => {
  const a = document.getElementById("sync-status");
  const b = document.getElementById("sync-detail");
  if (a) a.textContent = syncStatusText();
  if (b) b.textContent = syncDetailText();
});

function viewBackup() {
  const cfg = getSync();
  if (!cfg) {
    app.innerHTML = `
      ${header({ title: "Set up backup", back: true })}
      <main class="content">
        <p class="muted small">Paste the <strong>Web app URL</strong> from your Google Sheet's script and choose a passcode (at least 4 characters). On a second phone, paste the <strong>setup code</strong> instead and leave the passcode empty.</p>
        <textarea id="sync-url" class="import-box short-box" placeholder="https://script.google.com/macros/s/… or PTSYNC:…" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
        <input id="sync-code" class="note" type="text" placeholder="Passcode" autocapitalize="off" autocorrect="off" spellcheck="false">
        <div id="sync-msg" class="small status-msg"></div>
        <button class="btn primary wide" data-action="sync-connect">Connect</button>
      </main>`;
    return;
  }
  app.innerHTML = `
    ${header({ title: "Backup settings", back: true })}
    <main class="content">
      <ul class="list">
        <li class="row static"><span>Status</span><span class="row-meta" id="sync-status">${esc(syncStatusText())}</span></li>
        <li><button class="row accent-text" data-action="sync-now">Back up now</button></li>
        <li><button class="row accent-text" data-action="sync-restore">Restore from Google Sheet</button></li>
        <li><button class="row accent-text" data-action="sync-share">Set up another phone…</button></li>
        <li><button class="row danger-text" data-action="sync-disconnect">Turn off backup on this phone</button></li>
      </ul>
      <p class="muted small sync-detail" id="sync-detail">${esc(syncDetailText())}</p>
      <div id="sync-msg" class="small status-msg"></div>
      <textarea id="share-code" class="import-box short-box" readonly hidden></textarea>
    </main>`;
}

function syncMsg(text) {
  const el = document.getElementById("sync-msg");
  if (el) el.textContent = text;
}

async function syncConnect() {
  const raw = document.getElementById("sync-url").value.trim();
  const pass = document.getElementById("sync-code").value.trim();
  // A setup code works in either box.
  const fromCode = parseSetupCode(raw) || parseSetupCode(pass);
  if (fromCode && fromCode.error) return syncMsg(fromCode.error);
  const cfg = fromCode || { url: raw.replace(/\s+/g, ""), code: pass };
  if (!fromCode && !raw) return syncMsg("Paste the setup code (starts with PTSYNC:) or the Web app URL into the top box.");
  if (!fromCode && !/^https:\/\/script\.google(usercontent)?\.com\//.test(cfg.url)) return syncMsg("That isn't a setup code or a Google Web app URL. A setup code starts with PTSYNC: and a Web app URL starts with https://script.google.com/");
  if (!fromCode && cfg.code.length < 4) return syncMsg("Choose a passcode of at least 4 characters.");
  syncMsg("Connecting…");
  let r;
  try {
    r = await testConnection(cfg);
  } catch (e) {
    return syncMsg(e.message);
  }
  setSync(cfg);
  if (r.existing > 0 && allEntries().length === 0) {
    if (confirm(`Connected. Your Google Sheet already has ${r.existing} results for ${getProfile()}. Restore them to this phone?`)) {
      const n = await restoreEntries(await pullNow());
      toast(`Restored ${n} results`);
    }
  } else {
    await syncBackUp();
  }
  location.hash = "#/settings";
}

async function syncBackUp() {
  try {
    let r = await pushNow();
    if (r.empty) return toast("Nothing to back up yet");
    if (r.needsConfirm) {
      if (!confirm(`Your Google Sheet has ${r.existing} results for ${getProfile()}, but this phone only has ${r.incoming}.\n\nReplace the Sheet's copy with this phone's? (The old copy is kept in a "(previous)" tab.)`)) return;
      r = await pushNow({ force: true });
    }
    toast(r.ok ? "Backed up to Google Sheet" : r.error || "Backup failed");
  } catch (e) {
    toast("Backup failed");
    syncMsg(e.message);
  }
}

async function syncRestore() {
  try {
    syncMsg("Reading your Google Sheet…");
    const list = await pullNow();
    const n = await restoreEntries(list);
    syncMsg(n ? `Restored ${n} results.` : "Nothing to restore: this phone already has everything in the Sheet.");
    if (n) toast(`Restored ${n} results`);
  } catch (e) {
    syncMsg(e.message);
  }
}

async function syncShare() {
  const code = setupCode();
  const box = document.getElementById("share-code");
  box.hidden = false;
  box.value = code;
  try {
    await navigator.clipboard.writeText(code);
    syncMsg("Setup code copied. Send it to the other person; on their phone: Settings → Set up backup → paste it → Connect. It includes your passcode, so only send it to them.");
  } catch {
    box.select();
    syncMsg("Copy this setup code and send it to the other person. It includes your passcode, so only send it to them.");
  }
}

// ---------- import ----------

// Import codes are "PT1:" + base64 of gzipped JSON (short to paste), or plain JSON.
// The code is found anywhere in the pasted text, so pasting a whole message from Claude still works.
// Returns { data } or { error }.
async function parseImport(text) {
  const t = String(text || "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (!t.trim()) return { error: "Nothing was pasted." };
  let data = null;
  const m = t.match(/PT1:\s*([A-Za-z0-9+/=\s]+)/);
  if (m) {
    if (typeof DecompressionStream === "undefined") return { error: "This phone's software is too old to read import codes. Update iOS and try again." };
    try {
      const b64 = m[1].replace(/\s+/g, "");
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      data = JSON.parse(await new Response(stream).text());
    } catch {
      return { error: `Found the start of a code, but it's incomplete or damaged (${m[1].replace(/\s+/g, "").length} characters). Copy all of it and try again.` };
    }
  } else if (!t.includes("{") && /^[A-Za-z0-9+/=\s]{16,}$/.test(t.trim())) {
    // Older plain-base64 codes (before v0.4.1)
    try {
      const bin = atob(t.replace(/\s+/g, ""));
      data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    } catch {
      return { error: "Couldn't read that code. Copy all of it and try again." };
    }
  } else {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b < a) return { error: "Couldn't find an import code. It should start with PT1:" };
    try {
      data = JSON.parse(t.slice(a, b + 1));
    } catch {
      return { error: "Couldn't read that code. Copy all of it and try again." };
    }
  }
  if (!data || data.format !== "pt-import" || !Array.isArray(data.entries)) return { error: "That isn't a Performance Tracker import code." };
  return { data };
}

function viewImport() {
  app.innerHTML = `
    ${header({ title: "Import results", back: true })}
    <main class="content">
      <p class="muted small">Paste an import code from Claude below. Results you already have are skipped, so importing twice is safe. (App version ${esc(APP_VERSION)})</p>
      <textarea id="import-text" class="import-box" placeholder="Paste import code here" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <div id="import-status" class="small"></div>
      <button class="btn primary wide" data-action="run-import">Import</button>
    </main>`;
}

async function runImport() {
  const status = document.getElementById("import-status");
  const { data, error } = await parseImport(document.getElementById("import-text").value);
  if (error) {
    status.textContent = error;
    return;
  }
  const profile = getProfile();
  if (data.profile && data.profile !== profile && !confirm(`This code is for ${data.profile}, but this phone is set to ${profile}. Import anyway?`)) return;
  const movements = new Set(data.entries.map((e) => e.item)).size;
  if (!confirm(`Import ${data.entries.length} results across ${movements} movements into ${profile}'s records?`)) return;
  const { added, skipped } = await importEntries(data.entries);
  toast(`Imported ${added} results`);
  status.textContent = `Imported ${added}.${skipped ? ` Skipped ${skipped} (already saved or not recognised).` : ""}`;
}

// ---------- routing ----------

function route() {
  pending.then(render);
}

function render() {
  if (!getProfile()) return viewProfilePicker();
  const hash = location.hash || "#/";
  const [, page, arg] = hash.split("/");
  if (page === "item" && arg) return viewItem(decodeURIComponent(arg));
  if (page === "settings") return viewSettings();
  if (page === "import") return viewImport();
  if (page === "backup") return viewBackup();
  return viewHome();
}

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  if (action === "back") {
    if (history.length > 1) history.back();
    else location.hash = "#/";
  } else if (action === "toggle-history" || action === "history-remove") {
    const row = el.closest(".result-row");
    const list = row && row.closest(".results");
    if (!row || !list) return;
    const item = getItem(list.dataset.item);
    const slot = Number(row.dataset.slot);
    queueSave(row); // keep anything typed in this row before it's redrawn
    if (action === "toggle-history") {
      const key = historyKey(item, slot);
      openHistory.has(key) ? openHistory.delete(key) : openHistory.add(key);
      pending = pending.then(() => rerenderRow(item, slot));
    } else {
      const entry = entriesFor(item.id, slot).find((e) => e.id === el.dataset.id);
      if (!entry) return;
      const when = entry.date ? ` from ${formatDate(entry.date)}` : "";
      if (!confirm(`Remove ${historyText(item, entry)}${when} from your ${slotLabel(item, slot)} history? This can't be undone.`)) return;
      pending = pending
        .then(async () => {
          await deleteEntry(entry);
          if (entriesFor(item.id, slot).length < 2) openHistory.delete(historyKey(item, slot));
          rerenderRow(item, slot);
          toast("Removed");
        })
        .catch(() => toast("Couldn't remove. Try again."));
    }
  } else if (action === "pick-cat") {
    homeCat = el.dataset.cat;
    document.getElementById("pills").innerHTML = homePills();
    document.getElementById("sections").innerHTML = homeSections();
  } else if (action === "sync-connect") {
    pending = pending.then(syncConnect);
  } else if (action === "sync-now") {
    pending = pending.then(syncBackUp);
  } else if (action === "sync-restore") {
    pending = pending.then(syncRestore);
  } else if (action === "sync-share") {
    syncShare();
  } else if (action === "sync-disconnect") {
    if (confirm("Turn off Google Sheet backup on this phone? Your results stay on the phone and in the Sheet.")) {
      setSync(null);
      location.hash = "#/settings";
    }
  } else if (action === "run-import") {
    pending = pending.then(runImport).catch(() => toast("Import failed. Nothing was changed."));
  } else if (action === "pick-profile") {
    cancelSync();
    setProfile(el.dataset.name);
    location.hash = "#/";
    loadEntries().then(route);
  } else if (action === "change-profile") {
    if (confirm("Change which person this phone belongs to?")) {
      cancelSync();
      setProfile(null);
      location.hash = "#/";
      loadEntries().then(route);
    }
  }
});

const isHome = (hash) => !hash || hash === "#" || hash === "#/";
let lastHomeScroll = 0;

window.addEventListener("hashchange", (e) => {
  if (isHome(new URL(e.oldURL).hash)) lastHomeScroll = window.scrollY;
  flushActiveRow();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setTimeout(() => {
    route();
    pending.then(() => window.scrollTo(0, isHome(location.hash) ? lastHomeScroll : 0));
  }, 0);
});

setRowBuilder(sheetRows);
setChangeHook(markDirty);
window.addEventListener("online", () => scheduleSync(1000));
loadEntries().then(() => {
  route();
  scheduleSync(2000); // catch up on anything not yet backed up
});

// ---------- offline support ----------

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
