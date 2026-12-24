# NOTES.md

## Target
- Full-featured PWA (React + TypeScript + Vite) for Android Chrome on **OnePlus 13R** & **Motorola Edge 70**.
- No voice/mic features. Native Android scaffold remains only in git history (`e1233b6`).

## Done (Full App Built)
- **Packages:** `src/pairing`, `src/connection`, `src/library`, `src/transfer`, `src/sync`, `src/fun`, `src/security`, `src/components`.
- **Pairing & Connection:**
  - **Default zero-setup pairing (`peerJsTransport.ts`):** tap **Create Room & Link** → 6-char code + QR + one-tap **Share Link** (`?join=CODE`). Partner taps link, scans QR with phone camera, or enters code → connects P2P via PeerJS (`0.peerjs.com` signaling only; 3rd device rejected; E2E ECDH + safety code still verified).
  - Optional Firebase Spark signaling (`firebaseSignaling.ts` + `firestore.rules`) & manual SDP copy-paste tucked under Advanced.
  - **STUN/TURN:** live STUN + Metered global TURN (`global.relay.metered.ca:80/443`, `turns:443?transport=tcp`) configured via `VITE_TURN_URL` in gitignored `.env.local` (free 500 MB/month, no card). Verified HTTP `200` returning valid `iceServers` array.
  - Auto-reconnect on `online` / ICE disconnect (via Firebase when configured).
- **Security (`src/security/crypto.ts`):**
  - Non-extractable ECDH P-256 identity keypair & local AES-GCM-256 key in IndexedDB.
  - Derived shared AES-GCM key, 6-group safety code, SDP DTLS fingerprint display.
  - Optional salted PBKDF2-SHA256 in-app PIN gate.
  - Image EXIF/metadata stripping via canvas re-encode.
  - Privacy audit ("What Leaves Your Phones") inside Settings.
- **Library & Transfer:**
  - IndexedDB v2 (`db.ts`), pure-TS ID3v2 title/artist/album/APIC art parser (`metadata.ts`), SHA-256 deduplication, search by title/artist/album/addedBy.
  - Chunked WebRTC DataChannel transfer (`transferManager.ts`): 16 KB chunks, `bufferedAmount` backpressure, resumable IndexedDB partial chunks, final SHA-256 check, low-storage quota check, auto-download on play, "Download All" with total MB + Wi-Fi prompt.
- **Sync & Playlist:**
  - Shared playlist (`playlist.ts`): add, remove, reorder, next, prev, shuffle, repeat (`off`/`all`/`one`), synced P2P & persisted in IndexedDB.
  - NTP ping/pong clock offset, `+600ms` scheduled start, drift correction (`<40ms` noop, `40-500ms` `0.98/1.02` rate, `>500ms` seek), `seq` tie-breaker (`A` wins), pause-together on buffering/disconnect/pause, Media Session API lock screen & earbud controls, BT delay slider.
- **Couple Features & 18+ (`src/fun/`, `FunView.tsx`):**
  - Floating emojis, built-in & imported stickers (metadata-stripped), optional GIPHY GIFs (never used in 18+).
  - Kiss / Hug / Wink / Miss You / Thinking of You gestures with foreground `navigator.vibrate`.
  - Encrypted hold-to-reveal secret messages, song dedications, encrypted dated memories.
  - Dimmed date-night mode & calm mode.
  - Private 18+ section: off by default, dual-consent lock (both ON; either turns OFF immediately), encrypted P2P only, IndexedDB only (never gallery/GIPHY/server), hidden Media Session metadata, delete-for-both.
- **Mood, Visualizer & Chat Upgrade:**
  - Black & pink love theme with 4 switchable presets (`src/fun/themes.ts`: Velvet Rose, Midnight Berry, Sakura Dusk, Starlight Pink) + custom EXIF-stripped background photo with dim slider.
  - Subtle CSS ambient drift glow + slow-rotating translucent rings (paused in Calm mode).
  - Heart-shaped audio visualizer (`HeartVisualizer.tsx`) — lock-screen-safe heartbeat pulse by default, optional real `AnalyserNode` frequency bars toggle in Settings.
  - Main-screen Love Chat (`ChatFlashOverlay.tsx`) — E2E encrypted when paired, flashes on main screen with 5 random cute animations (`bloom`, `slide-heart`, `bounce-pop`, `sparkle-drift`, `tilt-glow`).
  - Media Session upgraded with `playbackState`, `setPositionState`, and `seekbackward`/`seekforward` + 1-tap `↻ Reconnect` button on topbar.
- **Verified:** `npm.cmd test` 8/8 files, **19/19 tests passed**; `tsc --noEmit && vite build` passed.

## Must Test on Real Phones (not yet verified by AI)
- Wi-Fi + Wi-Fi, Wi-Fi + mobile data, both mobile data (check if TURN is needed).
- Pairing safety code match, unpair/re-pair, 3rd-device rejection (after adding Firebase Spark config).
- Song import, SHA-256 dedupe, P2P chunk transfer, tab closed mid-transfer & resume, low-storage warning.
- Sync playback: play/pause/seek/skip/simultaneous press, screen locked 2+ min, incoming call interruption, BT earbuds disconnect & delay slider.
- Fun features: floating emojis, gestures/vibration, secret hold-to-reveal, memories, stickers, dual-consent 18+ toggle on/off, delete-for-both.
- Optional permanent free hosting: deploy `dist/` to Cloudflare Pages / GitHub Pages / Firebase Hosting (`docs/SETUP.md`).

## Known Limitations / Web Reality
- See `SPEC.md §10` (no screenshot blocking, no OS biometric resume lock, no direct cellular-call detection, no guaranteed OS backup exclusion, screen-locked timer throttling varies by Android Chrome/OEM, foreground-only vibration).
- Bundle warning: main chunk > 500 kB minified (due to Firebase SDK); fine for PWA, can lazy-load Firebase later if desired.

## Library Versions (installed)
- Node.js `26.15.1`, npm `11.21.3`
- `react` / `react-dom`: `^19.3.1`
- `vite`: `8.4.5`, `vitest`: `5.1.2`, `typescript`: `^5.8.0`
- `firebase` (installed via npm), `qrcode`, `@types/qrcode`
