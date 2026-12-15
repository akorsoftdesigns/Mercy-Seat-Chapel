#!/usr/bin/env node
/* ==========================================================================
   Mercy Seat Chapel — sends phone alerts
   Run by the GitHub workflow (cms-publish.yml, step "Send phone alerts") after
   each website update. It sends:
   - "live": once per stream, when assets/data/youtube-live.json says the
     service is live (live-watch.yml starts the update as soon as it is);
   - "events" / "messages": each Phone alert published in the dashboard during
     the last 2 days that hasn't been sent yet.
   Each device only gets the kinds it switched on in alerts.html.

       node scripts/send-alerts.mjs --subs subs.json --state sent.json --gone gone.json [--dry-run]

   --subs   the device list copied from SiteGround (api/alerts.php keeps it)
   --state  what has been sent already (kept on SiteGround next to the list; updated here)
   --gone   written here: devices that no longer accept alerts, to be removed
   Keys come from the workflow: VAPID_PUBLIC_KEY (variable) and VAPID_PRIVATE_KEY (secret).
   Nothing personal is printed in the log, only counts.
   ========================================================================== */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const DRY = args.includes("--dry-run");
const log = (...a) => console.log("[alerts]", ...a);
const RECENT_MS = 2 * 24 * 3600 * 1000;   // dashboard alerts older than this are never sent
const API_VERSION = "v2025-02-19";

const readJson = async (file, fallback) => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; } };

async function main() {
  const subs = await readJson(opt("--subs"), {});
  const statePath = opt("--state");
  const state = await readJson(statePath, {});
  state.sent ||= [];
  const messages = [];

  // 1. "We're live"
  const yt = await readJson(path.join(ROOT, "assets/data/youtube-live.json"), {});
  if (yt.status === "live" && yt.liveVideoId && yt.liveVideoId !== state.lastLive) {
    messages.push({ topic: "live", ttl: 3 * 3600, urgency: "high",
      payload: { title: "We’re live now", body: yt.title ? `${yt.title}: join us online.` : "Join the service online.", url: "live.html", tag: "live" } });
    state.lastLive = yt.liveVideoId;
  }

  // 2. Phone alerts written in the dashboard
  const projectId = process.env.SANITY_PROJECT_ID, dataset = process.env.SANITY_DATASET || "production";
  if (projectId) {
    const since = new Date(Date.now() - RECENT_MS).toISOString();
    const query = `*[_type == "phoneAlert" && _updatedAt > $since]{_id, kind, title, message, page}`;
    const url = `https://${projectId}.api.sanity.io/${API_VERSION}/data/query/${dataset}?query=${encodeURIComponent(query)}&$since=${encodeURIComponent(JSON.stringify(since))}&perspective=published`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Sanity answered ${res.status}`);
    for (const a of (await res.json()).result) {
      if (state.sent.includes(a._id) || !a.title || !["events", "messages"].includes(a.kind)) continue;
      messages.push({ topic: a.kind, ttl: 24 * 3600, urgency: "normal",
        payload: { title: a.title, body: a.message || "", url: a.page || "index.html", tag: a._id } });
      state.sent.push(a._id);
    }
    state.sent = state.sent.slice(-300);
  }

  const devices = Object.entries(subs);
  log(`${devices.length} device(s); ${messages.length} alert(s) to send.`);
  const gone = new Set();
  if (messages.length && devices.length) {
    const publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) throw new Error("VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are not set.");
    const mainJs = await readFile(path.join(ROOT, "assets/js/main.js"), "utf8");
    if (!mainJs.includes(`alertsPublicKey: "${publicKey}"`)) console.warn("[alerts] Warning: alertsPublicKey in main.js is not the same as VAPID_PUBLIC_KEY.");
    const webpush = DRY ? null : (await import("web-push")).default;
    webpush?.setVapidDetails("https://www.mercyseatchapel.org", publicKey, privateKey);

    for (const m of messages) {
      const targets = devices.filter(([endpoint, d]) => (d.topics || []).includes(m.topic) && !gone.has(endpoint));
      let ok = 0, failed = 0;
      if (DRY) { log(`[dry run] "${m.payload.title}" → ${targets.length} device(s)`); continue; }
      // 20 at a time
      for (let i = 0; i < targets.length; i += 20) {
        await Promise.all(targets.slice(i, i + 20).map(async ([endpoint, d]) => {
          if (gone.has(endpoint)) return;
          try {
            await webpush.sendNotification({ endpoint, keys: d.keys }, JSON.stringify(m.payload), { TTL: m.ttl, urgency: m.urgency, topic: m.payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined });
            ok++;
          } catch (e) {
            if (e.statusCode === 404 || e.statusCode === 410) gone.add(endpoint); else failed++;
          }
        }));
      }
      log(`"${m.payload.title}": sent to ${ok}, failed ${failed}.`);
    }
  }
  log(`${gone.size} device(s) no longer accept alerts.`);
  if (DRY) return;
  if (statePath) await writeFile(statePath, JSON.stringify(state));
  if (opt("--gone")) await writeFile(opt("--gone"), JSON.stringify([...gone]));
}

main().catch((e) => { console.error("[alerts] Not sent:", e.message); process.exit(1); });
