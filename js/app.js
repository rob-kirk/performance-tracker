import { CATEGORIES, STILL } from "./catalog.js";
import {
  PROFILES, getProfile, setProfile, getItems, getItem,
  loadEntries, entriesFor, addEntry, updateEntry, deleteEntry, storageOk,
} from "./store.js";
import {
  LIFT_REPS, todayISO, formatDate, formatValue, formatTime, splitRounds,
  isBetter, bestEntry, listSummary, readRow,
} from "./results.js";

const APP_VERSION = "0.2.0";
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
  return item.type === "weight_reps" ? LIFT_REPS : [0];
}

function slotLabel(item, slot) {
  switch (item.type) {
    case "weight_reps": return `${slot}RM`;
    case "max_reps": return "Max reps";
    case "time": return "Best time";
    case "rounds_reps": return "Best score";
    case "distance": return "Best distance";
    case "height": return "Best height";
    default: return "Best";
  }
}

function field(name, value, { mode = "decimal", placeholder = "", cls = "" } = {}) {
  return `<input class="field ${cls}" name="${name}" inputmode="${mode}" enterkeyhint="done"
    autocomplete="off" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(name)}">`;
}

function rowFields(item, best) {
  const v = best ? best.value : null;
  switch (item.type) {
    case "weight_reps":
      return `${field("value", v ?? "")}<span class="unit">lb</span>`;
    case "max_reps":
      return `${field("value", v ?? "", { mode: "numeric" })}<span class="unit">reps</span>`;
    case "time": {
      const t = v === null ? null : formatTime(v).split(":");
      const min = t ? String(Number(t.length === 3 ? Number(t[0]) * 60 + Number(t[1]) : t[0])) : "";
      const sec = t ? t[t.length - 1] : "";
      return `${field("min", min, { mode: "numeric", placeholder: "min", cls: "short" })}<span class="unit">:</span>${field("sec", sec, { mode: "numeric", placeholder: "sec", cls: "short" })}`;
    }
    case "rounds_reps": {
      const r = v === null ? null : splitRounds(v);
      return `${field("rounds", r ? r.rounds : "", { mode: "numeric", placeholder: "rds", cls: "short" })}<span class="unit">+</span>${field("reps", r ? r.reps : "", { mode: "numeric", placeholder: "reps", cls: "short" })}`;
    }
    default:
      return `${field("value", v ?? "")}<span class="unit">${esc(item.unit || "")}</span>`;
  }
}

function resultRow(item, slot) {
  const best = bestEntry(item, entriesFor(item.id, slot));
  return `
    <li class="result-row" data-slot="${slot}">
      <div class="result-label">
        <span>${esc(slotLabel(item, slot))}</span>
        <span class="result-date">${best ? esc(formatDate(best.date)) : ""}</span>
      </div>
      <div class="result-fields">${rowFields(item, best)}</div>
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
  const fields = Object.fromEntries([...row.querySelectorAll("input")].map((i) => [i.name, i.value]));
  const value = readRow(item, fields);
  const entries = entriesFor(item.id, slot);
  const best = bestEntry(item, entries);
  const label = slotLabel(item, slot);
  const today = todayISO();
  const refresh = () => {
    if (row.isConnected) row.outerHTML = resultRow(item, slot);
  };

  if (Number.isNaN(value)) {
    toast("That doesn't look like a valid number");
    return refresh();
  }
  if (value === null) {
    if (!best) return;
    if (best.date === today || confirm(`Remove your ${label} of ${formatValue(item, best.value)}?`)) {
      await deleteEntry(best);
      toast(`${label} removed`);
    }
    return refresh();
  }
  if (best && value === best.value) return refresh();

  if (!best) {
    await addEntry({ item: item.id, slot, value, unit: item.unit || (item.type === "weight_reps" ? "lb" : null), date: today });
    toast(`${label} saved`);
  } else if (best.date === today) {
    // Same day: treat it as fixing what was just typed.
    await updateEntry(best, { value });
    toast(`${label} updated`);
  } else if (isBetter(item, value, best.value)) {
    await addEntry({ item: item.id, slot, value, unit: best.unit, date: today });
    toast(`New ${label} PR!`);
  } else if (
    confirm(
      `Your ${label} is ${formatValue(item, best.value)} (set ${formatDate(best.date)}).\n\n` +
        `Change it to ${formatValue(item, value)}? Only do this to fix a mistake.`
    )
  ) {
    for (const e of entries) if (e !== best && isBetter(item, e.value, value)) await deleteEntry(e);
    await updateEntry(best, { value });
    toast(`${label} corrected`);
  }
  refresh();
}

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
  if (e.key === "Enter" && e.target.matches(".field")) e.target.blur();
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
      <h2 class="section-title">About</h2>
      <ul class="list">
        <li class="row static"><span>Version</span><span class="row-meta">${esc(APP_VERSION)}</span></li>
        <li class="row static"><span>Installed on Home Screen</span><span class="row-meta">${isStandalone() ? "Yes" : "No"}</span></li>
        <li><a class="row" href="https://repdb.co" target="_blank" rel="noopener"><span>Exercise illustrations by RepDB (repdb.co)</span><span class="chev">›</span></a></li>
      </ul>
    </main>`;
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
  return viewHome();
}

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  if (action === "back") {
    if (history.length > 1) history.back();
    else location.hash = "#/";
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
