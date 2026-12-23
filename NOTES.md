# NOTES.md

## Target
- PWA (React + TypeScript + Vite) for Android Chrome on **OnePlus 13R** & **Motorola Edge 70**.
- No voice/mic features. Native Android scaffold removed from working tree (kept in git history `e1233b6`).

## Done
- Updated `SPEC.md` for PWA pivot + explicit Section 10 (dropped/changed web limitations).
- Installed Node.js LTS `26.15.1` (`npm` `11.21.3`; use `npm.cmd` in PowerShell due to script execution policy).
- Verified Stage 1 PWA build & tests:
  - `npm.cmd install`: 88 packages, 0 vulnerabilities.
  - `npm.cmd test`: 2 test files, 6/6 tests passed (`sdpCodec.test.ts`, `syncEngine.test.ts`).
  - `npm.cmd run build`: `tsc --noEmit && vite build` passed (`dist/` built in 207ms, 73 kB gzip).
- Stage 1 contents: `sdpCodec.ts`, `peerClient.ts` (STUN DataChannel), `syncEngine.ts`, `audioStore.ts` (IndexedDB + Web Crypto SHA-256), `App.tsx` (Media Session API + live lock-screen telemetry), `manifest.webmanifest`, `sw.js`, `icon.svg`.

## Must Test on Real Phones (not yet verified)
- Deploy `dist/` to **HTTPS** (required by Android Chrome for `crypto.subtle`, clipboard, Service Worker, PWA install; plain LAN HTTP will block SHA-256 & clipboard).
- Test on **OnePlus 13R** & **Motorola Edge 70** in Android Chrome:
  1. Wi-Fi + Wi-Fi, Wi-Fi + mobile data, both mobile data (check if STUN connects or TURN is needed).
  2. Pick exact same MP3/M4A/FLAC (matching SHA-256 prefix).
  3. Play, pause, seek, simultaneous button press.
  4. Lock screen for 2+ min while music plays — check if sync/audio keep going, lock-screen Play/Pause syncs both phones, and watch `timeupdate gap` / `visibility` logs after unlocking.
  5. Test Bluetooth delay slider with earbuds connected.

## Next
- Wait for Stage 1 real-phone results (esp. screen-locked behavior & mobile-data STUN success) before Stage 2 (short architecture & plan).

## Library Versions (installed & locked)
- Node.js: `26.15.1` / npm: `11.21.3`
- `react` / `react-dom`: `^19.3.1`
- `vite`: `8.4.5`
- `vitest`: `5.1.2`
- `typescript`: `^5.8.0`
- `@vitejs/plugin-react`: `^5.0.0`
