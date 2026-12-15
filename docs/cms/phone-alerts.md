# Phone alerts: how they work and how to switch them on

## How it works

```
Phone (alerts.html, "This phone" card)
   │  taps "Turn on alerts" → the phone asks permission → chooses alert types
   ▼
SiteGround: api/alerts.php
   saves the phone's alert address + choices in  <site folder>/msc-alerts/subscriptions.json
   (one level ABOVE public_html, so nobody can open it in a browser)
   ▲
   │  copied over SSH for a moment, then deleted
GitHub: "Update website from dashboard" → step "Send phone alerts" (scripts/send-alerts.mjs)
   - "We're live": once per stream, as soon as the stream starts (live-watch.yml)
   - "Events & announcements" / "Messages from the church": Phone alerts published in the dashboard
   signs each alert with the PRIVATE key (a GitHub secret) and sends it via Google / Apple / Mozilla / Microsoft
   ▼
Phone shows the alert (sw.js); tapping it opens the page chosen in the alert
```

- **What is stored about a person:** only their phone's alert address, its two encryption codes, the alert types they chose and the date. No name, email, phone number or IP address.
- **Removing:** "Turn off alerts on this device" deletes the entry. Phones that uninstall the app or block alerts are removed automatically the next time an alert is sent.
- **Test mode:** the "This phone" card stays in test mode (nothing saved or sent) until `alertsPublicKey` is filled in `assets/js/main.js`, and always on any address other than www.mercyseatchapel.org (e.g. the GitHub Pages test copy).
- **iPhone/iPad:** alerts only work in the app added to the Home Screen (iOS 16.4 or newer). The card explains this.

## Switching it on (once)

1. **Make the keys on your own computer.** In GitHub Desktop choose *Repository → Open in Command Prompt* (or PowerShell), then type:

   ```
   node scripts/make-vapid-keys.mjs
   ```

   It shows a PUBLIC key and a PRIVATE key. Keep that window open for steps 2–4.
2. **Private key → GitHub secret.** github.com → this repository → **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Name: `VAPID_PRIVATE_KEY`. Value: the PRIVATE key. Save.
   Never paste the private key anywhere else: not in a chat, an email, a file or the dashboard.
3. **Public key → GitHub variable.** Same page → **Variables → New repository variable**. Name: `VAPID_PUBLIC_KEY`. Value: the PUBLIC key.
4. **Public key → the website.** Put the same PUBLIC key in `assets/js/main.js`, in `alertsPublicKey: ""` near the top (or send it to whoever maintains the site; it's safe to share).
5. Close the window with the keys.
6. **Dashboard webhook:** sanity.io/manage → project → API → Webhooks → edit the website webhook and add `"phoneAlert"` to its filter (see deployment.md), so dashboard alerts go out within minutes instead of at the next half-hourly update.
7. Publish the website (push to main). The first run creates the private `msc-alerts` folder on SiteGround.

Making new keys later means everyone has to turn alerts on again, so only do it if the private key was exposed.

## Sending an alert from the dashboard

Dashboard → **Phone alerts → Create**: choose the kind (*Events & announcements* or *Messages from the church*), a short title, a one- or two-sentence message and the page it opens. **Publish.** It goes out once, a few minutes later. Editing it afterwards does not send it again; only alerts published in the last 2 days are sent.

"We're live" alerts need nothing: they go out by themselves when the stream starts.

## Where things are

| What | Where |
| --- | --- |
| Alert types people can choose | `ALERT_TOPICS` in `assets/js/main.js` (+ `TOPICS` in `api/alerts.php`) |
| Wording of the "This phone" card | `alerts.html` |
| What a "We're live" alert says | `scripts/send-alerts.mjs` |
| How an alert looks and opens | `sw.js` (`push`, `notificationclick`) |
| Saving choices on SiteGround | `api/alerts.php` |
| Sending | `scripts/send-alerts.mjs`, step "Send phone alerts" in `.github/workflows/cms-publish.yml` |

## Switching it off

Delete the `VAPID_PRIVATE_KEY` secret (sending stops) and empty `alertsPublicKey` in `main.js` (the card goes back to test mode). To remove the stored list too, delete the `msc-alerts` folder above `public_html` in SiteGround's File Manager.
