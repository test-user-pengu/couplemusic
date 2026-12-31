# Free No-Card Wakeup Notification Setup (Cloudflare Workers)

Sends **empty** Web Push pings only — your phone always shows neutral text: **"Music" / "Tap to open"**. Zero chats, songs, photos, or 18+ data ever touch Cloudflare or Google.

1. Run `node scripts/gen-vapid.mjs` on your PC to generate your private VAPID keypair. *(Never commit the private JWK to GitHub.)*
2. Sign up free at https://dash.cloudflare.com/ (**no credit card required** for Workers + KV free tier: 100k requests/day, 1 GB KV).
3. Create a **KV Namespace** named `PUSH_KV` (**Storage & Databases → KV**).
4. Create a **Worker** (**Workers & Pages → Create Worker**), paste `worker/push-worker.js`, and **Deploy**.
5. In the Worker's **Settings → Variables and Secrets** & **Bindings**:
   - **KV binding:** `PUSH_KV` → your `PUSH_KV` namespace
   - **Secret:** `VAPID_PRIVATE_JWK` → paste JSON from step 1
   - **Var:** `VAPID_PUBLIC_KEY` → paste public key from step 1
   - **Var:** `VAPID_SUBJECT` → `mailto:you@example.com`
   - **Var:** `ALLOWED_ORIGIN` → `https://test-user-pengu.github.io`
6. Copy the Worker URL (`https://<name>.<subdomain>.workers.dev`) into **CoupleMusic → More → Push Worker URL** on both phones, then tap **Enable Notifications** on the **Pair** tab.
