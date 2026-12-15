/* Phone alert: a short message sent to the phones that switched on that kind of alert
   (alerts.html). Sent once by the website update (scripts/send-alerts.mjs) a few minutes
   after publishing. "We're live" alerts are automatic and are not made here. */
import { defineType, defineField } from "sanity";
import { BellIcon } from "../icons.js";
import { SITE_PAGES } from "./parts.js";

const KINDS = [
  { title: "Events & announcements", value: "events" },
  { title: "Messages from the church", value: "messages" }
];

export const phoneAlert = defineType({
  name: "phoneAlert", title: "Phone alert", type: "document", icon: BellIcon,
  description: "Sent once to everyone who switched on this kind of alert, a few minutes after you publish. Editing it afterwards does not send it again. Only alerts published in the last 2 days are sent.",
  fields: [
    defineField({ name: "kind", title: "Kind of alert", type: "string", options: { list: KINDS, layout: "radio" }, initialValue: "events",
      description: "Only people who switched this kind on will get it.", validation: (R) => R.required() }),
    defineField({ name: "title", title: "Title", type: "string", description: "Short, e.g. “Youth Night this Friday”.", validation: (R) => R.required().max(50) }),
    defineField({ name: "message", title: "Message", type: "text", rows: 2, description: "One or two short sentences. Phones may cut off longer text.", validation: (R) => R.required().max(150) }),
    defineField({ name: "page", title: "Opens this page when tapped", type: "string", options: { list: SITE_PAGES }, initialValue: "events.html" })
  ],
  orderings: [{ title: "Newest", name: "newest", by: [{ field: "_createdAt", direction: "desc" }] }],
  preview: {
    select: { title: "title", kind: "kind", message: "message" },
    prepare: ({ title, kind, message }) => ({ title, subtitle: [KINDS.find((k) => k.value === kind)?.title, message].filter(Boolean).join(" · ") })
  }
});
