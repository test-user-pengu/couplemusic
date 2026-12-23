# NOTES.md

## Phones & SDK
- OnePlus 13R (launched Android 15 / API 35, OxygenOS 15)
- Motorola Edge 70 (launched Android 16 / API 36, Hello UI)
- `minSdk = 35`, `compileSdk = 36`, `targetSdk = 36`

## Done
- Created fresh project at `C:\Users\subhu\Downloads\CoupleMusic` with `SPEC.md` and local git repo.
- Scaffolded Stage 1 audio-priority test APK (`com.couplemusic.app`):
  - WebRTC voice (`io.getstream:stream-webrtc-android:1.3.10`) with gzip+Base64 copy-paste SDP+ICE signaling (`stun:stun.l.google.com:19302`) — zero server/Firebase setup.
  - `JavaAudioDeviceModule` overridden to `AudioAttributes(USAGE_MEDIA, CONTENT_TYPE_MUSIC)` + selectable `AudioSource` (`MIC` vs `VOICE_COMMUNICATION`), AEC/NS toggles, and `setPreferredInputDevice(TYPE_BUILTIN_MIC)`.
  - Explicit `AudioManager.MODE_NORMAL` + `clearCommunicationDevice()` / SCO off enforcement + live telemetry (`mode`, active recording input device, active playback output device, `communicationDevice`, `isBluetoothScoOn`).
  - Built-in looping chord tone (`AudioTrack` `USAGE_MEDIA`) + system file picker (`OpenDocument` → `MediaPlayer` `USAGE_MEDIA`) so music plays on Bluetooth A2DP immediately.
  - Separate Music/Voice volume sliders, Mute, live mic RMS meter, unit tests for SDP codec (`SdpCodecTest`).

## Not Yet Verified (must run after Android Studio install)
- Project has **NOT** been compiled or tested yet (Android SDK / JDK 17 not installed on this machine).
- Must verify real Bluetooth A2DP stereo + built-in mic routing on **OnePlus 13R** and **Motorola Edge 70** (especially whether OxygenOS/Hello UI keeps `MODE_NORMAL` and `TYPE_BUILTIN_MIC` without dropping A2DP to HFP/SCO).

## Next
- Install Android Studio, open `C:\Users\subhu\Downloads\CoupleMusic`, sync Gradle, build debug APK, install on both phones, run Stage 1 2-phone audio test, report results (esp. audio quality + active recording/output device readout).
- Only after Stage 1 passes (or options are chosen if it fails), move to Stage 2 (short architecture & plan).

## Known Risks
- `MODE_NORMAL` + `USAGE_MEDIA` keeps A2DP stereo on most phones, but hardware AEC/NS may be weaker than `MODE_IN_COMMUNICATION` or OEMs may force SCO if `VOICE_COMMUNICATION` audio source is used (hence the live `MIC` vs `VOICE_COMMUNICATION` toggle in Stage 1).
- `setAudioMode` / `communicationDevice` in OxygenOS or Hello UI may override on WebRTC track start — watch the live telemetry line and test "Force Phone Mic + Normal Mode".
- Stage 1 uses `keepScreenOn` (no foreground service yet); locked-screen background voice FGS is Stage 6.
- `gradlew` jar is not committed; Android Studio will download Gradle `9.1.0` from `gradle-wrapper.properties`.

## Library Versions (verified via docs/Maven; not yet compiled)
- AGP: `9.0.0` (built-in Kotlin, no `org.jetbrains.kotlin.android` plugin)
- Gradle: `9.1.0`
- Compose Compiler plugin: `2.2.10`
- Compose BOM: `2026.11.01`
- `androidx.activity:activity-compose`: `1.13.1`
- `io.getstream:stream-webrtc-android`: `1.3.10`
- `junit:junit`: `4.13.2`
