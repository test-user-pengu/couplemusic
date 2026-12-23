# Zero-Budget Setup & Privacy Notes

## 1. Free Hosting (no card required)
Build with `npm.cmd run build` (outputs `dist/`).
- **Cloudflare Pages** (Direct Upload): free HTTPS, unlimited static requests, no card needed for Pages free plan.
- **GitHub Pages**: push repo and serve `dist/` over HTTPS (free, no card).
- **Firebase Hosting (Spark)**: free HTTPS tier (requires Firebase project, no card on Spark plan).

## 2. Optional Firebase Spark Signaling (pairing without copy-paste)
The app works immediately using **copy-paste Offer/Answer codes** with zero backend.
To enable QR / 6-digit code pairing & auto-reconnect signaling:
1. Create a Firebase project on the **Spark (free) plan** — do **not** attach a billing account.
2. Enable **Authentication → Anonymous**.
3. Create **Firestore Database** and paste `firestore.rules` into Rules.
4. Copy the public web config values (`apiKey`, `authDomain`, `projectId`, `appId`) into **Settings → Firebase** (or `.env` as `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).
   - Only public client keys belong in the frontend bundle. No secrets.
   - Signaling docs are deleted right after the P2P DataChannel opens.

## 3. Optional TURN Server (only if direct P2P / STUN fails on mobile data)
- Default uses free public STUN (`stun:stun.l.google.com:19302`).
- If both phones are behind strict symmetric NATs (some cellular carriers), you need TURN.
- **Warning:** Cloudflare TURN / Calls may ask for a payment method depending on account status/plan changes — verify current pricing before entering a card.
- **Free no-card alternative:** Use Wi-Fi on at least one phone, or self-host `coturn` on an already-owned server.
- Never put a TURN API secret in the browser bundle. If you deploy a server function that returns short-lived `{ urls, username, credential }` JSON, paste only its HTTPS endpoint URL in **Settings → TURN endpoint**.

## 4. Optional GIPHY GIFs
- Leave blank to disable GIPHY completely (zero external traffic).
- If enabled, add your own public GIPHY client key in **Settings → GIPHY** (or `VITE_GIPHY_KEY`).
- GIPHY is **never** used inside the private 18+ section. Follow GIPHY's current attribution/API terms.
