/* ==========================================================================
   Installed web app only: the Home screen, laid out like the Mercy Seat mobile app.
   Loaded by main.js (renderAppNav) on index.html when the site runs as the installed
   app; the website's homepage never loads this file and is unchanged.
   Content (nothing typed in here):
   - Watch card: assets/data/youtube-live.json (live or not) + the next streamed gathering;
     photo = the homepage's first hero photo (Homepage → Hero slides in the dashboard)
   - Latest Sermon: newest finished message in assets/data/youtube-sermons.json
   - This Week at MSC + scripture card: assets/data/app-home.json (written by the website
     build, studio/shared/app-home.js)
   - What's Happening: the same cards as the website slider (assets/partials/upcoming-events.html)
   Styles: "App Home screen" in style.css (all under html.app-home).
   ========================================================================== */
const TZ = "America/New_York";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const addDays = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (ymd, o) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...o });
const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const icon = (name) => `<i data-lucide="${name}"></i>`;
const drawIcons = () => window.lucide && lucide.createIcons();

// Quick actions under the Watch card (Connect opens the app's Connect screen)
const TILES = [
  { label: "Plan Your Visit", sub: "Times and Directions", href: "plan-a-visit.html", icon: "map-pin" },
  { label: "Give", sub: "Tithes, offerings and seeds", href: "give.html", icon: "hand-heart" },
  { label: "Prayer Request", sub: "Let us pray with you", href: "contact.html#prayer", icon: "hand-helping" },
  { label: "Connect", sub: "Ministries and departments", href: "index.html#connect", icon: "users" }
];

/* Screens of this page: index.html = Home, index.html#connect = Connect (opened from More).
   More is not a screen: it is a panel that slides up over whatever page is open (openMore below);
   index.html#more opens Home with that panel. Any other address shows Home. */
const SCREENS = { "#connect": renderConnect };
let SITE, theme, photos = [];

export function renderAppHome(opts) {
  SITE = opts.SITE;
  theme = opts.theme; // { dark(), set(dark) } from main.js

  // Photos from the website's homepage hero (managed in the dashboard), read before it is replaced
  photos = [...document.querySelectorAll(".hero__slide")].map((s) => (s.style.backgroundImage.match(/url\(["']?([^"')]+)/) || [])[1]).filter(Boolean);
  const show = () => {
    if (location.hash === "#more") { history.replaceState(null, "", "index.html"); openMore({}); }
    else if (sheet && !history.state?.ahSheet) closeMore(true); // a link inside More opened another screen of this page
    const main = document.getElementById("main");
    (SCREENS[location.hash] || renderHome)(main);
    window.scrollTo(0, 0);
    drawIcons();
    opts.onScreen?.(location.hash in SCREENS ? location.hash : "");
  };
  addEventListener("hashchange", show);
  // Back arrow (Connect); Escape works too
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-ah-leave]"); if (b) leave(b.dataset.ahLeave); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet && location.hash in SCREENS) document.querySelector("[data-ah-leave]")?.click(); });
  show();
}

/* ---------- More: a panel that slides up over the current page ----------
   Opened by the bottom bar's More button on any page (main.js). It closes by sliding back down,
   with its X, a swipe down from the top, Escape or the phone's back button, and shows the
   same page again. It has its own step in the browser history, so the back button closes it and,
   after following a link inside it, going back opens it again. */
/* The same kind of panel also shows Notifications (the bell on Home); it drops down from the top,
   where the bell is, and closes by sliding back up (from: "top"). */
const PANELS = {
  more: { title: "More", body: () => moreBody(), bind: (el) => bindMore(el) },
  notes: { title: "Notifications", from: "top", body: () => `<div data-ah-notes><p class="ah-empty">Loading…</p></div>`, bind: (el) => fillNotes(el) }
};
let sheet = null, sheetFrom = null;
export function openMore(opts = {}, { push = true, animate = true, kind = "more" } = {}) {
  if (opts.SITE) SITE = opts.SITE;
  if (opts.theme) theme = opts.theme;
  if (sheet) return;
  const panel = PANELS[kind] || PANELS.more;
  sheetFrom = document.activeElement;
  sheet = document.createElement("div");
  const top = panel.from === "top";
  sheet.className = "ah-sheet" + (top ? " ah-sheet--top" : "");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-label", panel.title);
  const grab = `<span class="ah-sheet__grab" aria-hidden="true"></span>`; // at the edge it is swiped from
  sheet.innerHTML = top ? screen(panel.title, panel.body(), { close: true }) + grab : grab + screen(panel.title, panel.body(), { close: true });
  // Dimmed page behind the panel; tapping it closes the panel
  const backdrop = document.createElement("div");
  backdrop.className = "ah-sheet-backdrop";
  backdrop.setAttribute("data-ah-sheet-close", "");
  sheet.backdrop = backdrop;
  document.body.append(backdrop, sheet);
  document.documentElement.classList.add("ah-sheet-open");
  drawIcons();
  panel.bind(sheet);
  bindSwipe(sheet, top ? -1 : 1);
  if (push) history.pushState({ ahSheet: kind }, "");
  if (animate) { sheet.getBoundingClientRect(); sheet.classList.add("is-open"); backdrop.classList.add("is-open"); } // start below the screen, then slide up
  else { sheet.classList.add("is-open", "is-still"); backdrop.classList.add("is-open"); }
  sheet.querySelector(".ah-close")?.focus({ preventScroll: true });
}
// X, swipe, Escape: go back one step (the back button does the same); closeMore runs on that step
const askCloseMore = () => (history.state?.ahSheet ? history.back() : closeMore());
function closeMore(now = false) {
  if (!sheet) return;
  const s = sheet;
  sheet = null;
  document.documentElement.classList.remove("ah-sheet-open");
  const gone = () => { s.remove(); s.backdrop?.remove(); };
  if (now) gone();
  else {
    s.classList.remove("is-open", "is-still", "is-dragging");
    s.backdrop?.classList.remove("is-open");
    s.style.transform = "";
    s.addEventListener("transitionend", gone, { once: true });
    setTimeout(gone, 600); // in case the slide is skipped (reduced motion)
  }
  sheetFrom?.focus?.({ preventScroll: true });
}
addEventListener("popstate", () => {
  if (sheet && !history.state?.ahSheet) closeMore();
  else if (!sheet && history.state?.ahSheet) openMore({}, { push: false, kind: history.state.ahSheet });
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sheet) askCloseMore(); });
document.addEventListener("click", (e) => {
  if (sheet && e.target.closest("[data-ah-sheet-close]")) askCloseMore();
  else if (e.target.closest("[data-ah-open-more]")) openMore({});
  else if (e.target.closest("[data-ah-open-notes]")) openMore({}, { kind: "notes" });
});

/* ---------- Notifications (the bell on Home) ----------
   - "We're live now" while a service is streaming (assets/data/youtube-live.json)
   - the church's phone alerts from the last 30 days, newest first (assets/data/notifications.json,
     written by the website build from the dashboard's "Phone alert" items; nothing is typed in here)
   - a link to this phone's alert settings (alerts.html)
   The bell shows a coral badge with the number of things newer than what this phone last opened. */
const NOTES_SEEN = "msc-app-notes-seen";
const NOTE_ICONS = { events: "calendar-days", messages: "message-circle", live: "radio" };
async function loadNotes() {
  const [live, data] = await Promise.all([getJson("assets/data/youtube-live.json"), getJson("assets/data/notifications.json")]);
  const list = (data?.notifications || []).map((n) => ({ ...n, href: n.page || "events.html" }));
  if (live?.status === "live") list.unshift({ id: "live-" + live.liveVideoId, kind: "live", title: "We’re live now", message: live.title || "Join the service online.", href: "live.html", date: new Date().toISOString(), now: true });
  return list;
}
const noteDate = (iso) => {
  const d = new Date(iso), mins = (Date.now() - d) / 6e4;
  if (mins < 60) return "Just now";
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });
};
async function fillNotes(root) {
  const box = root.querySelector("[data-ah-notes]");
  const list = await loadNotes();
  let seen = "";
  try {
    seen = localStorage.getItem(NOTES_SEEN) || "";
    localStorage.setItem(NOTES_SEEN, new Date().toISOString());
    const live = list.find((n) => n.now);
    if (live) localStorage.setItem(NOTES_SEEN + "-live", live.id);
  } catch (e) { /* not remembered */ }
  document.querySelectorAll("[data-ah-open-notes]").forEach((b) => { b.classList.remove("has-new"); b.querySelector(".ah-badge")?.remove(); b.setAttribute("aria-label", "Notifications"); });
  const item = (n) => `<a class="ah-row ah-note${!n.now && n.date > seen && seen ? " is-new" : ""}" href="${esc(n.href)}">
    <span class="ah-row__icon">${icon(NOTE_ICONS[n.kind] || "bell")}</span>
    <span class="ah-row__text"><b>${esc(n.title)}</b><span>${esc(n.message)}</span><small>${n.now ? "Live" : esc(noteDate(n.date))}</small></span>${icon("chevron-right")}</a>`;
  box.innerHTML = (list.length
    ? `<section class="ah-group"><h2>Latest</h2><div class="ah-rows">${list.map(item).join("")}</div></section>`
    : `<div class="ah-empty">${icon("bell")}<b>No notifications yet</b><span>News from the church and live services will show here.</span></div>`)
    + group("Settings", [{ icon: "bell-ring", title: "Alert settings", sub: "Choose which alerts this phone gets", href: "alerts.html" }]);
  drawIcons();
}
// Dot on the bell when something is newer than the last time Notifications was opened on this phone
async function markBell(btn) {
  const list = await loadNotes();
  let seen = "", seenLive = "";
  try { seen = localStorage.getItem(NOTES_SEEN) || ""; seenLive = localStorage.getItem(NOTES_SEEN + "-live") || ""; } catch (e) { /* no dot memory */ }
  const count = list.filter((n) => (n.now ? n.id !== seenLive : n.date > seen)).length;
  if (!btn || !count) return;
  // Coral badge with the number of new notifications (9+ above nine); cleared when Notifications opens (fillNotes)
  btn.classList.add("has-new");
  btn.insertAdjacentHTML("beforeend", `<span class="ah-badge" aria-hidden="true">${count > 9 ? "9+" : count}</span>`);
  btn.setAttribute("aria-label", `Notifications, ${count} new`);
}
// Swipe the panel back where it came from to close it (dir 1 = down for More, -1 = up for
// Notifications), once its list is scrolled to that end; a short pull springs back
function bindSwipe(el, dir = 1) {
  let y0 = null, dy = 0, t0 = 0;
  const atEdge = () => (dir > 0 ? el.scrollTop <= 0 : el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  el.addEventListener("touchstart", (e) => {
    if (!atEdge() || e.touches.length > 1) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    dy = (e.touches[0].clientY - y0) * dir; // distance in the closing direction
    if (dy <= 0 || !atEdge()) { if (dy < 0) y0 = null; el.classList.remove("is-dragging"); el.style.transform = ""; return; }
    e.preventDefault(); // no page pull-to-refresh while the panel follows the finger
    el.classList.add("is-dragging");
    el.style.transform = `translateY(${dy * dir}px)`;
  }, { passive: false });
  el.addEventListener("touchend", () => {
    if (y0 === null) return;
    y0 = null;
    el.classList.remove("is-dragging");
    if (dy > 120 || (dy > 40 && dy / (Date.now() - t0) > 0.5)) askCloseMore();
    else el.style.transform = "";
  });
}

function renderHome(main) {
  main.innerHTML = `
  <div class="ah">
    <header class="ah-head">
      <div class="ah-top">
        <img class="ah-logo ah-logo--light" src="${SITE.logoOnLight}" alt="${esc(SITE.name)}" width="150" height="29">
        <img class="ah-logo ah-logo--dark" src="${SITE.logo}" alt="${esc(SITE.name)}" width="150" height="29">
        <div class="ah-icons">
          <button type="button" class="ah-icon" data-ah-theme></button>
          <button type="button" class="ah-icon" data-ah-search aria-label="Search">${icon("search")}</button>
          <button type="button" class="ah-icon ah-icon--bell" data-ah-open-notes aria-label="Notifications">${icon("bell")}</button>
        </div>
      </div>
      <h1 class="ah-welcome">Welcome</h1>
      <p class="ah-sub">We’re glad you’re here.</p>
      <span class="ah-line" aria-hidden="true"></span>
    </header>
    <div class="ah-body">
      <p class="ah-offline" data-ah-offline hidden>${icon("wifi-off")}<span>You appear to be offline. Showing content saved on this device.</span></p>
      <a class="ah-watch" href="live.html" data-ah-watch>
        ${photos[0] ? `<img class="ah-watch__img" src="${esc(photos[0])}" alt="">` : ""}
        <span class="ah-watch__inner">
          <span class="ah-pill">${icon("monitor-play")}<span data-ah-pill>WATCH ONLINE</span></span>
          <span class="ah-watch__title" data-ah-watch-title>Worship Online</span>
          <span class="ah-watch__text" data-ah-watch-text>Worship with us online.</span>
          <span class="ah-watch__btn">${icon("play")}Watch Live</span>
        </span>
      </a>
      <nav class="ah-tiles" aria-label="Quick actions">
        ${TILES.map((t) => `<a class="ah-tile" href="${t.href}">${icon(t.icon)}<b>${t.label}</b><span>${t.sub}</span></a>`).join("")}
      </nav>
      <section data-ah-sermon hidden></section>
      <section data-ah-week hidden></section>
      <section data-ah-happening hidden></section>
      <section data-ah-verse hidden></section>
    </div>
  </div>`;

  markBell(main.querySelector("[data-ah-open-notes]"));
  main.querySelector("[data-ah-search]").addEventListener("click", () => document.querySelector(".app-side__search, .primary-nav .nav-search")?.click());
  // Moon / sun: switches the app's dark theme
  const themeBtn = main.querySelector("[data-ah-theme]");
  const drawTheme = () => {
    themeBtn.innerHTML = icon(theme.dark() ? "sun" : "moon");
    themeBtn.setAttribute("aria-label", theme.dark() ? "Switch to light theme" : "Switch to dark theme");
    drawIcons();
  };
  themeBtn.addEventListener("click", () => theme.set(!theme.dark()));
  document.addEventListener("msc-theme", () => { if (themeBtn.isConnected) drawTheme(); }); // any switch, also More's
  drawTheme();
  const offline = main.querySelector("[data-ah-offline]");
  const showOffline = () => { offline.hidden = navigator.onLine; };
  showOffline();
  addEventListener("online", showOffline);
  addEventListener("offline", showOffline);

  fillSections(main, photos);
}

/* ---------- List screens (More, Connect): grouped rows like the mobile app ---------- */
const row = (r) => `<a class="ah-row" href="${esc(r.href)}"${/^(https?:|tel:|mailto:)/.test(r.href) ? ' target="_blank" rel="noopener"' : ""}>
  <span class="ah-row__icon">${icon(r.icon)}</span>
  <span class="ah-row__text"><b>${esc(r.title)}</b>${r.sub ? `<span>${esc(r.sub)}</span>` : ""}</span>${icon("chevron-right")}</a>`;
const group = (title, rows, eyebrow) => `<section class="ah-group">${eyebrow ? `<span class="ah-eyebrow">${esc(eyebrow)}</span>` : ""}<h2>${title}</h2><div class="ah-rows">${rows.map((r) => (typeof r === "string" ? r : row(r))).join("")}</div></section>`;
// More → Settings: Theme = Light / Dark / Same as phone (main.js appTheme)
const THEME_CHOICES = [["light", "Light", "sun"], ["dark", "Dark", "moon"], ["phone", "Same as phone", "smartphone"]];
const themeRow = () => `<div class="ah-row ah-row--theme" role="radiogroup" aria-label="Theme" data-ah-theme-choice>
  <span class="ah-row__icon">${icon("sun-moon")}</span><span class="ah-row__text"><b>Theme</b></span>
  <div class="ah-seg">${THEME_CHOICES.map(([v, label, ic]) => `<button type="button" role="radio" aria-checked="${theme.choice() === v}" data-value="${v}">${icon(ic)}<span>${label}</span></button>`).join("")}</div></div>`;
// Full-screen screens without the bottom bar: nav.back = a back arrow that returns to where the person came from
// (Connect; opened directly it goes to nav.back), nav.close = an X at the top right that closes the More panel.
const screen = (title, body, nav = {}) => `<div class="ah ah--list"><header class="ah-bar${nav.close ? " ah-bar--close" : ""}">${nav.back ? `<button type="button" class="app-title__back" data-ah-leave="${nav.back}" aria-label="Back">${icon("chevron-left")}</button>` : ""}${nav.close ? `<h2 class="ah-bar__title">${title}</h2>` : `<h1 class="ah-bar__title">${title}</h1>`}${nav.close ? `<button type="button" class="ah-close" data-ah-sheet-close aria-label="Close ${title}">${icon("x")}</button>` : ""}</header><div class="ah-body">${body}</div></div>`;
const leave = (fallback) => (history.length > 1 ? history.back() : (location.hash = fallback));

// The More panel's content (openMore); links work from any page
function moreBody() {
  return [
    group("Take a step", [
      { icon: "users", title: "Connect", sub: "Ministries, departments and membership", href: "index.html#connect" },
      { icon: "hand-helping", title: "Prayer request", sub: "We’d be honoured to pray with you", href: "contact.html#prayer" },
      { icon: "heart", title: "Marriage counselling", sub: "Support for couples", href: "marriage-counselling.html" },
      { icon: "map-pin", title: "Plan your visit", sub: "Service times, directions, what to expect", href: "plan-a-visit.html" }
    ]),
    group("Our church", [
      { icon: "church", title: "Church information", sub: "Our story, Pastor’s message and beliefs", href: "about.html" },
      { icon: "users-round", title: "Leadership", sub: "Our pastors and ministers", href: "leadership.html" },
      { icon: "message-square-quote", title: "Testimonies", sub: "What God is doing among us", href: "testimonies.html" },
      { icon: "images", title: "Gallery", sub: "Photos from church life", href: "gallery.html" },
      { icon: "mail", title: "Contact", sub: "Phone, email and address", href: "index.html#connect" }
    ]),
    group("Settings", [
      themeRow(),
      { icon: "bell", title: "Phone alerts", sub: "Live services and news on this phone", href: "alerts.html" },
      { icon: "shield-check", title: "Privacy Policy", sub: "How we use and protect your information", href: "privacy.html" },
      { icon: "file-text", title: "Terms of Use", sub: "The rules for using this app and website", href: "terms.html" },
      { icon: "cookie", title: "Cookie Policy", sub: "What we save on your device and why", href: "cookies.html" }
    ]),
    `<p class="ah-foot">${esc(SITE.name)} · RCCG</p>`
  ].join("");
}
// More → Settings: the Theme choice changes in place (also when the moon button on Home changes it)
function bindMore(root) {
  const group = root.querySelector("[data-ah-theme-choice]");
  const btns = [...group.querySelectorAll("button")];
  const mark = () => btns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.value === theme.choice())));
  btns.forEach((b) => b.addEventListener("click", () => { if (b.dataset.value !== theme.choice()) theme.choose(b.dataset.value, mark); }));
  document.addEventListener("msc-theme", () => { if (group.isConnected) mark(); });
}

// Connect: ministries, departments and outreach are read from their own pages (written by the dashboard)
async function sectionRows(page) {
  try {
    const html = await fetch(page).then((r) => (r.ok ? r.text() : ""));
    return [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("article.zz__row[id]")].map((a) => ({
      href: `${page}#${a.id}`, title: a.querySelector("h2")?.textContent.trim() || "", tag: a.querySelector(".zz__tag")?.textContent.trim() || "",
      text: a.querySelector("p")?.textContent.trim() || "", img: a.querySelector("img")?.getAttribute("src") || "", alt: a.querySelector("img")?.getAttribute("alt") || ""
    })).filter((x) => x.title);
  } catch (e) { return []; }
}

function renderConnect(main) {
  main.innerHTML = screen("Connect", `
    <div class="ah-welcomecard">
      <span class="ah-eyebrow">New here?</span>
      <h2>We’d love to meet you</h2>
      <p>Find out what to expect on your first visit, or fill in a welcome card so we can say hello.</p>
      <div><a class="btn btn--primary" href="plan-a-visit.html">Plan a visit</a><a class="btn btn--outline-light" href="first-timer.html">Welcome card</a></div>
    </div>
    ${group("Become part of the family", [
      { icon: "users", title: "Become a member", sub: "From your first visit to finding your place", href: "become-a-member.html" },
      { icon: "sparkles", title: "Our vision & values", sub: "What guides everything we do", href: "our-vision-values.html" }
    ], "Belong")}
    <section class="ah-group" data-ah-ministries hidden></section>
    <section class="ah-group" data-ah-departments hidden></section>
    <section class="ah-group" data-ah-outreach hidden></section>
    ${group("Contact", [
      { icon: "phone", title: "Call the church", sub: SITE.phone, href: SITE.phoneHref },
      { icon: "mail", title: "Email us", sub: SITE.email, href: "mailto:" + SITE.email },
      { icon: "map-pin", title: "Visit us", sub: SITE.address, href: SITE.mapsUrl },
      { icon: "message-circle", title: "Contact form", sub: "Send us a message", href: "contact.html" }
    ], "Get in touch")}`, { back: "#more" });

  Promise.all(["ministries.html", "departments.html", "outreach.html"].map(sectionRows)).then(([mins, deps, outs]) => {
    const put = (sel, html) => { const el = main.querySelector(sel); if (el && html) { el.innerHTML = html; el.hidden = false; } };
    if (mins.length) put("[data-ah-ministries]", `<span class="ah-eyebrow">Find your place</span><div class="ah-sec ah-sec--in"><h2>Ministries</h2><a href="ministries.html">All${icon("chevron-right")}</a></div>
      <div class="ah-rail">${mins.map((m) => `<a class="ah-card ah-feature ah-feature--sm" href="${esc(m.href)}">
        <span class="ah-feature__img">${m.img ? `<img src="${esc(m.img)}" alt="${esc(m.alt)}" loading="lazy">` : ""}</span>
        <span class="ah-feature__body"><span class="ah-card__title">${esc(m.title)}</span><span class="ah-oneline">${esc(oneLine(m))}</span></span></a>`).join("")}</div>`);
    if (deps.length) put("[data-ah-departments]", `<span class="ah-eyebrow">Serve</span><h2>Departments</h2><div class="ah-rows">${deps.map((d) => row({ icon: "church", title: d.title, sub: oneLine(d), href: d.href })).join("")}</div>`);
    if (outs.length) put("[data-ah-outreach]", `<span class="ah-eyebrow">Mercy for many</span><div class="ah-sec ah-sec--in"><h2>Outreach &amp; community</h2><a href="outreach.html">All${icon("chevron-right")}</a></div><div class="ah-rows">${outs.map((o) => row({ icon: "hand-heart", title: o.title, sub: o.tag, href: o.href })).join("")}</div>`);
    drawIcons();
  });
}

/* Connect: one short line under each ministry and department (app only). Keyed by the item's
   address on its page (the part after #), so renaming it in the dashboard keeps its line.
   A new ministry or department without a line here shows its label from the dashboard. */
const ONE_LINES = {
  "ministries.html#children": "Children and teenagers",
  "ministries.html#revive": "Young adults, 18–29",
  "ministries.html#pillars-of-mercy": "The women’s ministry",
  "ministries.html#fundamentals": "The men’s ministry",
  "ministries.html#empowerment": "Education, jobs and business",
  "departments.html#choir": "Music and worship",
  "departments.html#evangelism": "Evangelism and soul winning",
  "departments.html#drama": "God’s Word through acting",
  "departments.html#multimedia": "Sound, video and photos",
  "departments.html#information-technology": "The church’s technology",
  "departments.html#marriage-counselling": "Support for couples"
};
const oneLine = (item) => ONE_LINES[item.href] || (item.tag && item.tag !== item.title ? item.tag : "");

const sectionHead = (title, action, href) => `<div class="ah-sec"><h2>${title}</h2>${action ? `<a href="${href}">${action}${icon("chevron-right")}</a>` : ""}</div>`;

async function fillSections(main, photos) {
  const [home, live, streams, partial] = await Promise.all([
    getJson("assets/data/app-home.json"),
    getJson("assets/data/youtube-live.json"),
    getJson("assets/data/youtube-streams.json"),
    fetch("assets/partials/upcoming-events.html").then((r) => (r.ok ? r.text() : "")).catch(() => "")
  ]);
  if (!main.querySelector("[data-ah-watch]")) return; // another screen was opened meanwhile
  const today = todayYmd();
  const gatherings = (home?.gatherings || []).filter((g) => g.date >= today);

  // Watch card: "LIVE" only while the channel is live (same check as the website's live bar)
  const isLive = live?.status === "live";
  const next = gatherings.find((g) => (home?.streamed || []).includes(g.id)) || gatherings[0];
  const set = (sel, text) => { const el = main.querySelector(sel); if (el) el.textContent = text; };
  if (isLive) {
    main.querySelector("[data-ah-watch]").classList.add("is-live");
    set("[data-ah-pill]", "LIVE");
    set("[data-ah-watch-title]", "We’re Live Now");
    set("[data-ah-watch-text]", "Join us now for worship.");
  } else if (next) {
    set("[data-ah-watch-title]", next.title);
    set("[data-ah-watch-text]", `Streamed live ${next.date === today ? "today" : fmt(next.date, { weekday: "long" })}${next.time ? ` at ${next.time}` : ""}.`);
  }

  // Latest Services: the church channel's last finished livestream (newest first in
  // youtube-streams.json); opens the Watch page, whose player shows this same stream when we're not live
  const sermon = (streams || []).find((v) => !v.live && !v.upcoming);
  if (sermon) fill(main, "[data-ah-sermon]", sectionHead("Latest Services", "See All", "live.html") + `
    <a class="ah-card ah-sermon" href="live.html">
      <span class="ah-sermon__thumb"><img src="https://i.ytimg.com/vi/${esc(sermon.id)}/hqdefault.jpg" alt="" loading="lazy"><span class="ah-play">${icon("play")}</span></span>
      <span class="ah-sermon__body"><span class="ah-card__title">${esc(sermon.title)}</span>
        ${sermon.date ? `<span class="ah-meta">${icon("clock")}${fmt(sermon.date, { month: "short", day: "numeric", year: "numeric" })}</span>` : ""}</span>
    </a>`);

  // This week: gatherings in the next 7 days (or the next three if the week is quiet)
  const inWeek = gatherings.filter((g) => g.date <= addDays(today, 6));
  const week = (inWeek.length ? inWeek : gatherings).slice(0, 3);
  if (week.length) fill(main, "[data-ah-week]", sectionHead("This Week at MSC", "See All Events", "events.html") + `<div class="ah-list">${week.map((g) => `
    <a class="ah-card ah-event" href="${esc(g.href)}">
      <span class="ah-date"><span>${fmt(g.date, { weekday: "short" }).toUpperCase()}</span><b>${fmt(g.date, { month: "short", day: "numeric" }).toUpperCase()}</b></span>
      <span class="ah-event__body"><span class="ah-card__title">${esc(g.title)}</span>
        <span class="ah-meta">${icon("map-pin")}<span>${esc([g.time, g.where].filter(Boolean).join("  •  "))}</span></span></span>
      <span class="ah-chev">${icon("chevron-right")}</span>
    </a>`).join("")}</div>`);

  // What's Happening: the website slider's cards
  const slides = [...new DOMParser().parseFromString(partial, "text/html").querySelectorAll(".event-slider__slide")].map((s) => {
    const meta = [...s.querySelectorAll(".special-program__meta span")].map((x) => x.textContent.trim());
    const day = (meta[0] || "").match(/^(\w{3})\w*,\s*(\w{3})\w*\s+(\d+)/);
    const when = (s.querySelector(".eyebrow")?.textContent || "").split("·")[0].trim();
    const time = meta.find((m) => /\d(:\d\d)?\s*[AP]M/i.test(m) && !/,\s*\d{4}/.test(m)) || "";
    const img = s.querySelector("img");
    return {
      title: s.querySelector("h3")?.textContent.trim() || "",
      eyebrow: day ? `${day[1]}, ${day[2]} ${day[3]}`.toUpperCase() : "",
      text: [when, time].filter(Boolean).join(" · "),
      img: img?.getAttribute("src") || "", alt: img?.getAttribute("alt") || "",
      href: s.querySelector("a[href]")?.getAttribute("href") || "events.html"
    };
  }).filter((s) => s.title);
  if (slides.length) fill(main, "[data-ah-happening]", sectionHead("What’s Happening") + `<div class="ah-rail">${slides.map((s) => `
    <a class="ah-card ah-feature" href="${esc(s.href)}">
      <span class="ah-feature__img">${s.img ? `<img src="${esc(s.img)}" alt="${esc(s.alt)}" loading="lazy">` : ""}</span>
      <span class="ah-feature__body">${s.eyebrow ? `<span class="ah-eyebrow">${esc(s.eyebrow)}</span>` : ""}<span class="ah-card__title">${esc(s.title)}</span>${s.text ? `<span class="ah-meta">${esc(s.text)}</span>` : ""}</span>
    </a>`).join("")}</div>`);

  // Scripture: the verse set on the next event that has one (hidden when none is coming up)
  const verse = (home?.verses || []).find((v) => !v.until || v.until >= today);
  if (verse) fill(main, "[data-ah-verse]", `
    <a class="ah-verse" href="${esc(verse.href)}">
      ${photos[2] || photos[0] ? `<img src="${esc(photos[2] || photos[0])}" alt="" loading="lazy">` : ""}
      <span class="ah-verse__inner"><span class="ah-verse__label">${icon("book-open-text")}Word for ${esc(verse.label)}</span>
        <span class="ah-verse__text">“${esc(verse.text)}”</span>${verse.cite ? `<span class="ah-verse__cite">${esc(verse.cite)}</span>` : ""}</span>
    </a>`);
  drawIcons();
}

function fill(main, sel, html) {
  const el = main.querySelector(sel);
  if (!el) return;
  el.innerHTML = html;
  el.hidden = false;
}
