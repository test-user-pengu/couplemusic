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

## 3. TURN Server (needed when far apart on mobile data / strict NAT)
Verified Dec 2026:
- PeerJS's old public TURN relays (`eu-0/us-0.turn.peerjs.com:3478`) are **NXDOMAIN** (dead).
- `openrelay.metered.ca` resolves to `192.0.2.1` (not live).
- **Cloudflare Realtime TURN** gives 1,000 GB/month free, **but requires a credit card**.
- **Metered.ca free developer account (`global.relay.metered.ca:80/443`, verified TCP reachable):** **no credit card required** (free monthly TURN tier).
  1. Sign up free at https://www.metered.ca/ → create a TURN app.
  2. Copy the credentials endpoint URL (`https://<your-app>.metered.live/api/v1/turn/credentials?apiKey=...`).
  3. Paste it into **Settings → TURN credentials URL** on both phones and tap **Save Settings**.
  *(Warning: never put a paid/private secret key with billing enabled inside the client bundle — use only the free no-card tier, or proxy it via a free server function.)*

## 4. Optional GIPHY GIFs
- Leave blank to disable GIPHY completely (zero external traffic).
- If enabled, add your own public GIPHY client key in **Settings → GIPHY** (or `VITE_GIPHY_KEY`).
- GIPHY is **never** used inside the private 18+ section. Follow GIPHY's current attribution/API terms.
