#!/usr/bin/env node
/* ==========================================================================
   Makes the key pair for phone alerts ("VAPID" keys). Run it ONCE, yourself:

       node scripts/make-vapid-keys.mjs

   It prints two keys on your screen and saves nothing:
   - PUBLIC key  → GitHub variable VAPID_PUBLIC_KEY, and alertsPublicKey in assets/js/main.js.
                   It is safe to share.
   - PRIVATE key → GitHub secret VAPID_PRIVATE_KEY, and nowhere else.
                   Never paste it into a chat, an email, a file or the dashboard.
   Making a new pair later means everyone has to turn alerts on again.
   Steps with pictures: docs/cms/phone-alerts.md
   ========================================================================== */
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pub = publicKey.export({ format: "jwk" });
const priv = privateKey.export({ format: "jwk" });
// Browsers expect the public key as one block: 0x04 + x + y (base64url)
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]);

console.log(`
PUBLIC key (safe to share; GitHub variable VAPID_PUBLIC_KEY and alertsPublicKey in main.js):

${raw.toString("base64url")}

PRIVATE key (GitHub secret VAPID_PRIVATE_KEY ONLY. Copy it straight into GitHub, then close this window):

${priv.d}
`);
