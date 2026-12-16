/* Installed web app: data for its Home screen (assets/js/app-home.js), written by the website
   build into assets/data/app-home.json. Not used by the website itself.
   - gatherings: every date of each regular gathering in the next 45 days (cancelled and replaced
     days left out), sorted by date and time; the app keeps the ones from today on, so the list
     stays right between builds.
   - streamed: the gatherings in Homepage → "Livestream schedule" (the Watch Live card names the next one).
   - verses: scripture set on events, special events first (the app shows the first one not over). */
import { occurrences, formatTime, parseTime, todayInChurchTz } from "./schedule.js";

export function appHomeData(events, home, link, today = todayInChurchTz()) {
  const where = (e) => (e.showPrayerLine && !e.location ? "On the prayer line" : e.attendance === "online" ? "Online" : e.location || "");
  const href = (e) => { const h = link(e.buttons?.[0]?.link).href; return h && h !== "#" ? h : "events.html"; };
  const live = events.filter((e) => !e.archived);

  const gatherings = [];
  for (const e of live.filter((x) => x.kind === "recurring" && x.recurrence)) {
    for (const o of occurrences(e.recurrence, e.exceptions, today, 45)) {
      const x = o.exception;
      if (x?.kind === "cancelled" || x?.kind === "replaced") continue;
      const t = x?.time || e.startTime || "";
      gatherings.push({ id: e._id, title: e.title, date: o.date, time: t ? formatTime(t) : "", mins: parseTime(t) ?? 9999, where: where(e), href: href(e) });
    }
  }
  gatherings.sort((a, b) => (a.date === b.date ? a.mins - b.mins : a.date < b.date ? -1 : 1));

  const verses = [
    ...live.filter((e) => e.kind !== "recurring" && e.startDate).sort((a, b) => (a.startDate < b.startDate ? -1 : 1)),
    ...live.filter((e) => e.kind === "recurring")
  ].filter((e) => e.verse?.text).map((e) => ({
    label: e.shortTitle || e.title, text: e.verse.text, cite: e.verse.cite || "", href: href(e),
    until: e.kind === "recurring" ? "" : e.endDate || e.startDate
  }));

  return {
    gatherings: gatherings.map(({ mins, ...g }) => g),
    streamed: (home?.liveSchedule || []).map((r) => r._ref).filter(Boolean),
    verses
  };
}
