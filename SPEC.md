# Private Couple Music App (Android Chrome PWA)

Build a private Progressive Web App (PWA) for Android Chrome for exactly 2 consenting adults (OnePlus 13R & Motorola Edge 70). Hosted free (static SPA). Treat this file as the source of truth.

## 0. Working rules (follow strictly)
- Save AI usage: short replies, no repeating the plan or unchanged code, edit only the needed lines.
- One stage per turn, then stop and wait for me.
- Do not add features that are not listed here.
- Keep `NOTES.md` updated (done, next, known bugs, library versions) so a new chat can continue.
- Never guess an API, version or free-tier limit. Check current official docs, or say you are unsure.
- If something here is impossible or contradictory, tell me and offer options. Do not fake it.
- Never say something works unless it was built and tested. Tell me what I must test myself.
- Fix all build errors and failed tests before the next stage. Commit to local git after each stage.

## 1. Tech
- React + TypeScript + Vite (PWA for Android Chrome), hosted free (e.g. GitHub Pages / Cloudflare Pages / Firebase Hosting).
- Packages under `src/`: `pairing`, `connection`, `library`, `transfer`, `sync`, `fun`, `security`.
- Web platform APIs: HTMLAudioElement + **Media Session API** for playback, **IndexedDB** for local storage, **Web Crypto API** for hashing/encryption/keys, WebRTC DataChannel for P2P.
- Target phones: OnePlus 13R (Android 15/16) & Motorola Edge 70 (Android 16), Android Chrome.

## 2. Server, zero budget
- Firebase free plan (Spark): anonymous auth + Firestore or Realtime Database, only for pairing and WebRTC signaling. Nothing paid.
- Security rules: only the 2 paired users can read or write their data. Delete signaling data after connecting.
- Connect directly using STUN. Use TURN (e.g. Cloudflare free allowance) only if direct fails. TURN credentials must be short-lived from a free server function; never put TURN secret in the client bundle.
- Warn before anything needs a card or could cost money, and give a free alternative.
- Songs and photos are never stored on a server.

## 3. Pairing
- Phone A shows a one-time code or QR that expires in 10 minutes. Phone B enters or scans it.
- Exchange public keys and show a matching safety code on both phones to confirm.
- Reject any third device. Allow unpair and re-pair for a lost phone.
- Reconnect automatically after network changes, and show connection status.

## 4. Library and transfer
- Import MP3, M4A and FLAC with the browser file picker into **IndexedDB**. No file-system/storage permission.
- One combined searchable list (title, artist, album, art, who added it). Both can add songs.
- Identify songs by SHA-256 hash (Web Crypto) so duplicates appear once.
- A song transfers over the WebRTC data channel on first play, in small chunks with flow control, resume and hash check.
- "Download all": Wi-Fi by default (best effort via Network Information API where supported), show total size first.
- Handle: quota/low storage, broken file, other phone offline (mark song unavailable).

## 5. Sync playback
- Shared playlist: add, remove, reorder, next, previous, shuffle, repeat. Survives app restarts (IndexedDB).
- Both phones play their local copy of the same file.
- Estimate clock offset with repeated ping messages; schedule start times slightly in the future.
- Check drift every few seconds: small drift, adjust `playbackRate` very slightly; over 500 ms, seek.
- Play, pause, seek and skip from either phone affect both. Use sequence numbers so simultaneous presses end in the same state.
- Best-effort pause/resume together on buffering, disconnect, or playback interruption (e.g. phone call triggering `pause`).
- Background playback, lock screen and earbud button controls via **Media Session API**.
- Manual delay slider to correct Bluetooth earbud latency.

## 6. Couple features
- Floating, dancing, bursting emojis (visual sync to playback/beats where available).
- Stickers (built-in and imported) and optional GIPHY GIFs (following GIPHY's current terms).
- Kiss, hug, wink, miss-you and "thinking of you", each with animation and vibration (foreground only; `navigator.vibrate`).
- Hold-to-reveal secret messages, song dedications, saved memories with dates.
- Dimmed date-night mode with soft glow, and calm mode to stop animations.
- Animations never cover controls or interrupt audio.

## 7. Private 18+ section
- For 2 consenting adults only. Import own adult stickers and GIFs; flirty emoji combos, Love Dice, spicy decks, and custom private prompts.
- Unlocked by default for the couple (optional local "Hide 18+ section" toggle in Settings for quick privacy).
- Sent encrypted, phone to phone only (WebRTC DataChannel). Never through GIPHY or any server.
- Stored only inside IndexedDB (never saved to phone gallery).
- Either can delete sent items from both phones when connected.

## 8. Privacy and security
- End-to-end encryption (Web Crypto); verify WebRTC SDP DTLS fingerprints against paired public keys.
- Non-extractable Web Crypto keys stored in IndexedDB; encrypt private messages, memories and 18+ items locally.
- Optional PIN lock inside the app (soft UI gate).
- No microphone, gallery, camera, contacts or location permissions. Use browser file picker and strip image metadata via canvas re-encode.
- No analytics, ads or tracking. No private data in logs.
- Only public client keys (Firebase, GIPHY) may be in the bundle; no private secrets.
- At the end, list everything that leaves our phones and who can see it.

## 9. Design
- Dark, romantic, simple, usable with one hand.
- Screens: pairing, player, search/library, playlist, fun panel, settings.
- Clear messages for connecting, transferring, offline and error states.

## 10. Dropped / Changed (website cannot do these)
- **All voice & microphone features removed** (old Section 6, mic test stage, mic/BT permissions).
- **Screenshot blocking (`FLAG_SECURE`)** — dropped; websites cannot block screenshots or recents previews.
- **Hardware Android Keystore** — replaced with non-extractable Web Crypto keys in IndexedDB (less isolated than hardware-backed Keystore).
- **OS biometric app lock on resume** — replaced with optional in-app PIN lock (soft UI gate; OS cannot shield recents thumbnail).
- **Direct OS incoming-call detection** — dropped; best-effort detection only via `<audio>` pause / interruption events.
- **Guaranteed OS backup exclusion (`allowBackup=false`)** — browsers manage site-data backup policy; IndexedDB keeps media out of the phone gallery, but app code cannot enforce OS-level backup exclusion.
- **Guaranteed background timers/transfers with screen locked & no audio** — Android Chrome throttles JS timers (`setInterval`) in hidden tabs and may freeze idle DataChannels; active audio helps keep the tab alive, so screen-locked sync must be verified on real phones.
- **Foreground-only vibration** — `navigator.vibrate()` does not run while screen is locked/backgrounded.
- **Exact Wi-Fi-only detection** — `navigator.connection` varies/may be incomplete on Android Chrome (best effort + user confirm).
- **Notification blur** — replaced by hiding private titles/art from Web Notifications & Media Session metadata.
- **Final signed APK** — replaced by free HTTPS static hosting (installable PWA).

## 11. Build stages (stop after each)
1. **Stage 1:** Two phones connect (WebRTC DataChannel) and play one song in sync, including with the screen locked.
2. Short architecture and plan; wait for approval.
3. Pairing and connection (Firebase free signaling + QR/code + safety code).
4. Library and transfer (IndexedDB, SHA-256, chunked P2P transfer).
5. Full sync playback and shared playlist.
6. Couple features and 18+ section.
7. Security review, full testing, free deployment.

## 12. Testing
Automated unit tests (Vitest) where possible + short 2-phone steps covering: Wi-Fi with mobile data, both on mobile data, screen locked, incoming call, earbuds disconnecting, tab/app closed mid-transfer, both pressing buttons together.

## Done means
Every listed feature passes its test on both phones, or is clearly reported as not possible with the reason.
