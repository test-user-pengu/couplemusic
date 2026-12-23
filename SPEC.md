# Super Prompt: Private Couple Music App (Android)

Act as a senior Android developer. Build the app described here for exactly 2 adults (me and my partner). We are both on Android, may be far apart, and I may be a beginner. This is a private experiment. Treat this file as the source of truth.

## 0. Working rules (follow strictly)
- Save AI usage: short replies, no repeating the plan or unchanged code, edit only the needed lines.
- One stage per turn, then stop and wait for me.
- Do not add features that are not listed here.
- Keep NOTES.md updated (done, next, known bugs, library versions) so a new chat can continue.
- Never guess an API, version or free-tier limit. Check current official docs, or say you are unsure.
- If something here is impossible or contradictory, tell me and offer options. Do not fake it.
- Never say something works unless it was built and tested. Tell me what I must test myself.
- Fix all build errors and failed tests before the next stage. Commit to local git after each stage.

## 1. Tech
- Kotlin, Jetpack Compose, one app module with clear packages: pairing, connection, library, transfer, sync, voice, fun, security.
- Media3 (ExoPlayer + MediaSessionService) for playback.
- A currently maintained Android WebRTC library (verify before choosing).
- Room for the local database.
- Ask me for both phone models and Android versions, then set minSdk.

## 2. Server, zero budget
- Firebase free plan: anonymous auth and Firestore or Realtime Database, used only for pairing and WebRTC signaling. Do not use anything that needs the paid plan.
- Security rules: only the 2 paired users can read or write their data. Delete signaling data after connecting.
- Connect directly using STUN. Use TURN (e.g. Cloudflare free allowance) only if direct fails. TURN credentials must be short-lived and issued by a free server function; never put the TURN secret in the APK.
- Warn me before anything needs a card or could cost money, and give a free alternative.
- Songs, voice and photos are never stored on a server.

## 3. Pairing
- Phone A shows a one-time code or QR that expires in 10 minutes. Phone B enters or scans it.
- Exchange public keys and show a matching safety code on both phones to confirm.
- Reject any third device. Allow unpair and re-pair for a lost phone.
- Reconnect automatically after network changes, and show connection status.

## 4. Library and transfer
- Import MP3, M4A and FLAC with the system file picker into an app music folder. No all-files permission.
- One combined searchable list (title, artist, album, art, who added it). We can both add songs.
- Identify songs by SHA-256 hash so duplicates appear once.
- A song transfers over the WebRTC data channel on first play, in small chunks with flow control, resume and hash check.
- "Download all": Wi-Fi by default, show total size first.
- Handle: low storage, broken file, other phone offline (mark song unavailable).

## 5. Sync playback
- Shared playlist: add, remove, reorder, next, previous, shuffle, repeat. It survives app restarts.
- Both phones play their local copy of the same file.
- Estimate clock offset with repeated ping messages; schedule start times slightly in the future.
- Check drift every few seconds: small drift, adjust speed very slightly; over 500 ms, seek.
- Play, pause, seek and skip from either phone affect both. Use sequence numbers so simultaneous presses end in the same state.
- If one phone buffers, gets a phone call or disconnects, pause both and resume together.
- Background playback, lock screen and earbud button controls.
- Provide a manual delay slider to correct Bluetooth earbud latency.

## 6. Voice
- Live voice over WebRTC while music plays, with mute and level meters.
- Goal: capture from the phone's built-in mic while music and partner's voice play on Bluetooth earbuds over A2DP.
- Keep audio mode normal, do not start Bluetooth SCO or call mode, play voice as media audio, and set the preferred input to the built-in mic. Check what WebRTC does by default and override it.
- Mic selector: phone or earbuds. Warn that the earbud mic can lower music quality.
- Separate music and voice volume, optional music ducking, echo cancellation and noise suppression toggles.
- Foreground service and permissions so it keeps working with the screen locked, where Android allows.

## 7. Couple features
- Floating, dancing, bursting emojis that pulse with the music.
- Stickers (built-in and imported) and GIPHY GIFs, following GIPHY's current terms. Make GIPHY optional.
- Kiss, hug, wink, miss-you and "thinking of you", each with its own animation and vibration.
- Hold-to-reveal secret messages, song dedications, saved memories with dates.
- Dimmed date-night mode with soft glow, and calm mode to stop animations.
- Animations never cover controls or interrupt audio.

## 8. Private 18+ section
- For 2 consenting adults only. We import our own adult stickers and GIFs; flirty emoji combos.
- Off by default. Works only while both switch it on; either can turn it off at once.
- Sent encrypted, phone to phone only. Never through GIPHY or any server.
- Hidden from the phone gallery, excluded from backup, blurred in notifications.
- Either of us can delete sent items from both phones when connected.

## 9. Privacy and security
- End-to-end encryption; verify WebRTC fingerprints against the paired keys.
- Keys in Android Keystore; encrypt private messages, memories and 18+ items on the phone.
- Optional app lock (biometric or PIN) and screenshot blocking.
- No gallery, camera, contacts or location permission. Use system pickers and strip photo metadata.
- No analytics, ads, tracking or voice recording. No private data in logs. Disable cloud backup.
- Only public client keys (Firebase, GIPHY) may be in the APK; no private secrets.
- At the end, list everything that leaves our phones and who can see it.

## 10. Design
- Dark, romantic, simple, usable with one hand.
- Screens: pairing, player, search/library, playlist, fun panel, settings.
- Clear messages for connecting, transferring, offline and error states.

## 11. Build stages (stop after each)
1. Test APK: two phones talk using the phone mic while music plays on Bluetooth earbuds in good quality. If it fails, stop and give options.
2. Short architecture and plan; wait for my approval.
3. Pairing and connection.
4. Library and transfer.
5. Sync playback and playlist.
6. Voice inside the app.
7. Couple features and 18+ section.
8. Security review, full testing, final signed APK.

## 12. Testing
For each stage, write automated tests where possible and give me short steps for 2 real phones. Cover: Wi-Fi with mobile data, both on mobile data, screen locked, incoming call, earbuds disconnecting, app closed mid-transfer, both pressing buttons together.

## Done means
Every listed feature passes its test on both our phones, or is clearly reported to me as not possible, with the reason.
