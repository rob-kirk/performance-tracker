import { CATEGORIES, STILL } from "./catalog.js";
import {
  PROFILES, getProfile, setProfile, getItems, getItem,
  loadEntries, entriesFor, addEntry, updateEntry, deleteEntry, importEntries, storageOk,
} from "./store.js";
import {
  LIFT_REPS, RX, SCALED, isWod, todayISO, formatDate, formatValue, formatEntry, formatTime, splitRounds,
  isBetterEntry, sameResult, bestEntry, listSummary, readRow, readLoad,
} from "./results.js";

const APP_VERSION = "0.4.2";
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
  return `<span class="thumb" aria-hidden="true"><img src="img/moves/${esc(item.img)}-peak.webp" alt="" loading="lazy" width="44" height="44"></span>`;
}

function hero(item) {
  if (!item.img) return "";
  const base = `img/moves/${esc(item.img)}`;
  if (STILL.has(item.img)) {
    return `<div class="hero"><img src="${base}-peak.webp" alt="${esc(item.name)} illustration"></div>`;
  }
  return `<div class="hero animated" role="img" aria-label="${esc(item.name)} illustration">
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
        ${PROFILES.map((p) => `<button class="btn primary" data-action="pick-profile" data-name="${esc(p)}">${esc(p)}</button>`).join("")}
      </div>
      <p class="muted small">Each phone keeps its own records. You can change this later in Settings.</p>
    </main>`;
}

function homeSections(query) {
  const q = query.trim().toLowerCase();
  const items = getItems().filter((i) => !q || i.name.toLowerCase().includes(q));

  const sections = CATEGORIES.map((cat) => {
    const list = items.filter((i) => i.category === cat.id);
    if (!list.length) return "";
    return `
      <section>
        <h2 class="section-title">${esc(cat.name)}</h2>
        <ul class="list">
          ${list
            .map(
              (i) => `
            <li><a class="row" href="#/item/${esc(i.id)}">
              <span class="row-main">${thumb(i)}<span>${esc(i.name)}</span></span>
              <span class="row-meta"><span class="best">${esc(listSummary(i, entriesFor))}</span><span class="chev">›</span></span>
            </a></li>`
            )
            .join("")}
        </ul>
      </section>`;
  }).join("");

  return sections || `<p class="muted center-text">Nothing matches “${esc(query)}”.</p>`;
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
      <input id="search" class="search" type="search" placeholder="Search" autocomplete="off" />
      <div id="sections">${homeSections("")}</div>
    </main>`;

  const search = document.getElementById("search");
  const sections = document.getElementById("sections");
  search.addEventListener("input", () => {
    sections.innerHTML = homeSections(search.value);
  });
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

function resultRow(item, slot) {
  const best = bestEntry(item, entriesFor(item.id, slot));
  const capped = !!(best && best.capped);
  const total = item.type === "oly_total" && best ? ` · ${formatValue(item, best.value)}` : "";
  return `
    <li class="result-row" data-slot="${slot}">
      <div class="result-top">
        <div class="result-label">
          <span>${esc(slotLabel(item, slot))}${esc(total)}</span>
          <span class="result-date">${best ? esc(formatDate(best.date)) : ""}</span>
        </div>
        <div class="result-fields">${rowFields(item, best, capped)}</div>
      </div>
      ${wodExtras(item, slot, best, capped)}
    </li>`;
}

function viewItem(id) {
  const item = getItem(id);
  if (!item) {
    location.hash = "#/";
    return;
  }
  app.innerHTML = `
    ${header({ title: item.name, back: true })}
    <main class="content">
      ${hero(item)}
      <ul class="list results" data-item="${esc(item.id)}">
        ${slotsFor(item).map((slot) => resultRow(item, slot)).join("")}
      </ul>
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
  const refresh = () => {
    if (row.isConnected) row.outerHTML = resultRow(item, slot);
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
    toast(isBetterEntry(item, candidate, best) ? `New ${label} PR!` : `${label} saved`);
  } else if (
    confirm(
      `Your ${label} is ${formatEntry(item, best)}${when(best)}.\n\n` +
        `Change it to ${formatEntry(item, candidate)}? Only do this to fix a mistake.`
    )
  ) {
    for (const e of entries) if (e !== best && isBetterEntry(item, e, candidate)) await deleteEntry(e);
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

app.addEventListener("focusout", (e) => {
  const row = e.target.closest && e.target.closest(".result-row");
  const list = row && row.closest(".results");
  if (!row || !list) return;
  // Only act when focus has left the whole row.
  setTimeout(() => {
    if (row.contains(document.activeElement)) return;
    const item = getItem(list.dataset.item);
    const slot = Number(row.dataset.slot);
    pending = pending.then(() => saveRow(item, slot, row)).catch(() => toast("Couldn't save. Try again."));
  }, 0);
});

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
  return viewHome();
}

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  if (action === "back") {
    if (history.length > 1) history.back();
    else location.hash = "#/";
  } else if (action === "run-import") {
    pending = pending.then(runImport).catch(() => toast("Import failed. Nothing was changed."));
  } else if (action === "pick-profile") {
    setProfile(el.dataset.name);
    location.hash = "#/";
    loadEntries().then(route);
  } else if (action === "change-profile") {
    if (confirm("Change which person this phone belongs to?")) {
      setProfile(null);
      location.hash = "#/";
      loadEntries().then(route);
    }
  }
});

window.addEventListener("hashchange", () => {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  setTimeout(() => {
    route();
    pending.then(() => window.scrollTo(0, 0));
  }, 0);
});

loadEntries().then(route);

// ---------- offline support ----------

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
