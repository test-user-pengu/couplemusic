# NOTES.md

## Target
- PWA (React + TypeScript + Vite) for Android Chrome on **OnePlus 13R** & **Motorola Edge 70**.
- No voice/mic features. Native Android scaffold removed from working tree (kept in git history `e1233b6`).

## Done
- Updated `SPEC.md` for PWA pivot + explicit Section 10 (dropped/changed web limitations).
- Scaffolded Stage 1 PWA (`CoupleMusic`):
  - `src/connection/sdpCodec.ts` — copy-paste Base64URL SDP+ICE encoder/decoder (zero server setup for Stage 1).
  - `src/connection/peerClient.ts` — WebRTC DataChannel (`sync`) with `stun:stun.l.google.com:19302` and 4s ICE gathering timeout.
  - `src/sync/syncEngine.ts` — pure TS NTP-style ping/pong clock offset, `seq` conflict resolution (higher `seq` wins, `'A'` tie-breaker), scheduled start (`+600ms`), drift controller (`<40ms` noop, `40..500ms` rate nudge `0.98/1.02`, `>500ms` seek), manual BT delay offset.
  - `src/library/audioStore.ts` — IndexedDB persistence (`couple-music-db`) + Web Crypto SHA-256 hash.
  - `src/App.tsx` — dark one-hand Stage 1 UI, Media Session API (`play`/`pause`/`seekto`), live telemetry (`RTT`, `offset`, `drift`, `rate`, `seq`, `visibility`, event log for screen-lock check).
  - `public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg` — installable PWA shell.
  - Unit tests: `src/connection/sdpCodec.test.ts`, `src/sync/syncEngine.test.ts`.

## Blockers / Not Yet Verified
- **Node.js / npm is NOT installed** on this PC (`winget` is available). So `npm install`, `npm run build`, and `npm test` have **NOT** been run yet.
- WebRTC + Media Session + screen-locked timer throttling on Android Chrome (OnePlus 13R & Moto Edge 70) must be tested on real devices over **HTTPS** (or `localhost` via adb port forward; Android Chrome requires HTTPS for PWA install & reliable Media Session/Service Worker).

## Next
- Install Node.js LTS (e.g. `winget install OpenJS.NodeJS.LTS`), run `npm install`, `npm test`, `npm run build`, fix any errors.
- Host `dist/` on a free HTTPS host (e.g. Cloudflare Pages / GitHub Pages) or serve locally via HTTPS/tunnel, then run Stage 1 2-phone sync + screen-locked test.
- Stop and wait for Stage 1 results before Stage 2.

## Library Versions (checked via web; not yet installed/locked)
- `react` / `react-dom`: `^19.3.1`
- `vite`: `^8.4.5`
- `@vitejs/plugin-react`: `^5.0.0` (verify exact compatible version on `npm install`)
- `typescript`: `^5.8.0`
- `vitest`: `^5.1.2`
