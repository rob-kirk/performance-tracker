// Offline support.
// Network first (so updates show up straight away when online), falling back to the saved copy when
// there's no signal, or after 2.5 s on weak gym Wi-Fi if a saved copy exists. With no saved copy it
// keeps waiting for the network rather than showing a broken page. Only good responses are saved.
const CACHE = "pt-v12";
const SLOW_MS = 2500;
const SHELL = [
  "./",
  "index.html",
  "css/app.css",
  "js/app.js",
  "js/catalog.js",
  "js/store.js",
  "js/results.js",
  "js/sync.js",
  "manifest.webmanifest",
  "icons/icon-180.png",
  "icons/icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  const network = fetch(req, { cache: "no-cache" }).then(async (res) => {
    if (res.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(req, res.clone()); // never save error pages or Wi-Fi login pages
    }
    return res;
  });
  event.waitUntil(network.catch(() => {})); // let a slow download finish and refresh the saved copy
  event.respondWith(respond(req, network));
});

async function respond(req, network) {
  const cached =
    (await caches.match(req, { ignoreSearch: true })) ||
    (req.mode === "navigate" ? await caches.match("index.html") : undefined);
  if (!cached) {
    return network.catch(() => new Response("You're offline and this hasn't been saved on the phone yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    }));
  }
  const slow = new Promise((resolve) => setTimeout(() => resolve(null), SLOW_MS));
  const fresh = network.then((res) => (res.ok ? res : null), () => null);
  return (await Promise.race([fresh, slow])) || cached;
}
