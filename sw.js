/* ==========================================================================
   Mercy Seat Chapel — service worker (the installable app's background helper)
   Registered by main.js (initServiceWorker). What it does:
   - Pages, styles and scripts: always fetched fresh from the internet first, so
     visitors see each update straight away; the saved copy is used only when
     there is no connection (or the connection is very slow).
   - Pictures and fonts: shown from the saved copy for speed, refreshed in the background.
   - No connection and no saved copy of a page → offline.html ("You're offline").
   - Phone alerts: shows them and opens the right page when tapped (end of this file).
   Privacy: private pages (PRIVATE below) and anything that isn't a plain public
   page visit (form sends, logins, the dashboard, other websites) are never saved.
   Updating: content changes need nothing here. Change VERSION only when this
   file's rules change; open apps then switch to the new version by themselves.
   ========================================================================== */
const VERSION = "msc-2026-12-16a";
const CORE = `${VERSION}-core`;       // the offline page and what it needs (never trimmed)
const CACHE = `${VERSION}-site`;      // pages, styles, scripts, data
const MEDIA = `${VERSION}-media`;     // pictures and fonts
const MAX_PAGES = 40;                 // saved pages kept on the device (oldest removed first)
const MAX_MEDIA = 150;                // saved pictures/fonts
const SLOW_MS = 4000;                 // wait this long for the internet before using a saved page

// Never saved on the device: private or personal pages (shared by direct link / application forms)
const PRIVATE = [/\/membership-form\.html$/i, /\/first-timer\.html$/i, /\/job-[^/]*\.html$/i, /\/(admin|studio)(\/|$)/i];
// Fonts and the icon library from other sites (public files with a fixed version) may be saved for offline use
const SHARED_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com"];

const scope = new URL(self.registration.scope);
const OFFLINE = new URL("offline.html", scope).href;
// Saved when the app is installed, so the offline page always looks right
const START = ["offline.html", "assets/css/style.css", "assets/js/main.js", "assets/images/mercy-seat-logo-white.png",
  "assets/images/app/icon-192.png", "assets/images/msc-favicon.png"].map((p) => new URL(p, scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CORE).then((c) => c.addAll(START)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Remove saved files from older versions of this file, then anything private that slipped in
    for (const key of await caches.keys()) if (!key.startsWith(VERSION)) await caches.delete(key);
    for (const name of [CORE, CACHE, MEDIA]) {
      const c = await caches.open(name);
      for (const req of await c.keys()) if (isPrivate(new URL(req.url))) await c.delete(req);
    }
    await self.clients.claim();
  })());
});

const isPrivate = (url) => PRIVATE.some((re) => re.test(url.pathname));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;   // form sends, video ranges: straight to the internet
  const url = new URL(req.url);
  const sameSite = url.origin === scope.origin;

  if (!sameSite) {
    if (SHARED_HOSTS.includes(url.hostname)) event.respondWith(savedFirst(req, MEDIA));
    return;                                                           // YouTube, maps, giving etc.: untouched
  }
  if (isPrivate(url)) {
    // Private pages: never saved. Without internet, show the offline page.
    if (req.mode === "navigate") event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (req.mode === "navigate") return event.respondWith(page(req));
  if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(url.pathname)) return event.respondWith(savedFirst(req, MEDIA));
  if (url.search && !url.pathname.endsWith(".json")) return;         // anything with a query string: not saved
  event.respondWith(freshFirst(req));                                 // styles, scripts, data files
});

// Pages: internet first (with a time limit), then the saved copy, then the offline page
async function page(req) {
  try {
    return await freshFirst(req, SLOW_MS);
  } catch {
    return (await caches.match(OFFLINE)) || Response.error();
  }
}

async function freshFirst(req, waitMs) {
  const cache = await caches.open(START.includes(req.url) ? CORE : CACHE); // the offline page's own files stay up to date too
  const url = new URL(req.url);
  // Addresses with ?… are not saved (they could carry something typed into a form); data files are fine
  const keep = !url.search || url.pathname.endsWith(".json");
  const key = url.origin + url.pathname;  // one saved copy per file (data files are asked for with ?t=… to skip old copies)
  const network = fetchFresh(req).then((res) => {
    if (keep && res.ok && res.type === "basic") cache.put(key, res.clone()).then(() => trim(CACHE, MAX_PAGES + 40)); // pages + their styles/scripts/data
    return res;
  });
  if (!waitMs) return network.catch(async (err) => (await caches.match(req, { ignoreSearch: true })) || Promise.reject(err));
  const saved = await caches.match(req, { ignoreSearch: true });
  if (!saved) return network;
  // Slow connection: use the saved copy after waitMs (the fresh copy is still saved for next time)
  return Promise.race([network.catch(() => saved), new Promise((r) => setTimeout(() => r(saved), waitMs))]);
}

// Ask the server every time instead of taking the browser's own short-term copy (GitHub lets browsers reuse
// files for 10 minutes, so a fresh update could show late or half-updated). Unchanged files cost only a tiny check.
async function fetchFresh(req) {
  if (req.mode !== "navigate") return fetch(req, { cache: "no-cache" });
  const res = await fetch(req.url, { cache: "no-cache", credentials: "same-origin" });
  return res.redirected ? fetch(req) : res; // an address that redirects: let the browser handle it as before
}

async function savedFirst(req, name) {
  const cache = await caches.open(name);
  const saved = await caches.match(req);
  const network = fetch(req).then((res) => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone()).then(() => trim(name, MAX_MEDIA));
    return res;
  });
  if (saved) { network.catch(() => {}); return saved; }
  return network;
}

/* Phone alerts (turned on in alerts.html). The server sends JSON: { title, body, url, tag }.
   Tapping the alert opens that page of our site in the app (or a browser tab). */
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "Mercy Seat Chapel", {
    body: d.body || "",
    icon: new URL("assets/images/app/icon-192.png", scope).href,
    badge: new URL("assets/images/logo-ms-mark.png", scope).href,   // small white mark in Android's top bar
    tag: d.tag || undefined,                                         // same tag = replaces the older alert
    data: { url: d.url || "./" }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = new URL(event.notification.data?.url || "./", scope);
  if (url.origin !== scope.origin) url = scope;                      // alerts only ever open our own site
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = open.find((c) => new URL(c.url).origin === scope.origin);
    if (win) { await win.focus(); return win.navigate(url.href).catch(() => {}); }
    return self.clients.openWindow(url.href);
  })());
});

// Keep the number of saved files under a limit (oldest first)
async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
