import { CATEGORIES, RESULT_TYPES } from "./catalog.js";
import { PROFILES, getProfile, setProfile, getItems, getItem } from "./store.js";

const APP_VERSION = "0.1.0 (Stage 1)";
const app = document.getElementById("app");

// ---------- helpers ----------

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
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
              <span>${esc(i.name)}</span>
              <span class="row-meta">${esc(RESULT_TYPES[i.type].label)} <span class="chev">›</span></span>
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

  app.innerHTML = `
    ${header({ title: `${profile}'s PRs`, right: `<a class="link" href="#/settings">Settings</a>` })}
    <main class="content">
      ${installTip}
      <input id="search" class="search" type="search" placeholder="Search" autocomplete="off" />
      <div id="sections">${homeSections("")}</div>
    </main>`;

  const search = document.getElementById("search");
  const sections = document.getElementById("sections");
  search.addEventListener("input", () => {
    sections.innerHTML = homeSections(search.value);
  });
}

function viewItem(id) {
  const item = getItem(id);
  if (!item) {
    location.hash = "#/";
    return;
  }
  const type = RESULT_TYPES[item.type];
  const cat = CATEGORIES.find((c) => c.id === item.category);
  app.innerHTML = `
    ${header({ title: item.name, back: true })}
    <main class="content">
      <ul class="list">
        <li class="row static"><span>Category</span><span class="row-meta">${esc(cat ? cat.name : "")}</span></li>
        <li class="row static"><span>Result type</span><span class="row-meta">${esc(type.label)}</span></li>
        <li class="row static"><span>Better is</span><span class="row-meta">${type.better === "lower" ? "Lower" : "Higher"}</span></li>
      </ul>
      <div class="empty">
        <p><strong>No results yet.</strong></p>
        <p class="muted">Logging results arrives in Stage 2.</p>
      </div>
    </main>`;
}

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
      </ul>
    </main>`;
}

// ---------- routing ----------

function route() {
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
    route();
  } else if (action === "change-profile") {
    if (confirm("Change which person this phone belongs to?")) {
      setProfile(null);
      location.hash = "#/";
      route();
    }
  }
});

window.addEventListener("hashchange", () => {
  route();
  window.scrollTo(0, 0);
});

route();

// ---------- offline support ----------

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
