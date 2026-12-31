import { useState } from 'react';
import { THEME_PRESETS, type ThemeId } from '../fun/themes';
import type { FirebaseClientConfig } from '../pairing/firebaseSignaling';

interface SettingsViewProps {
  dateNight: boolean;
  calmMode: boolean;
  themeId: ThemeId;
  hasCustomBg: boolean;
  bgDim: number;
  liveFreqViz: boolean;
  msgChime: boolean;
  hideAdultSection: boolean;
  lockEnabled: boolean;
  hasPin: boolean;
  biometricSupported: boolean;
  biometricEnabled: boolean;
  autoLockSec: number;
  manualDelayMs: number;
  firebaseConfig: FirebaseClientConfig;
  turnEndpoint: string;
  pushWorkerUrl: string;
  giphyKey: string;
  onDateNight: (v: boolean) => void;
  onCalmMode: (v: boolean) => void;
  onThemeChange: (id: ThemeId) => void;
  onPickCustomBg: (file: File) => void;
  onClearCustomBg: () => void;
  onBgDimChange: (v: number) => void;
  onLiveFreqVizChange: (v: boolean) => void;
  onMsgChimeChange: (v: boolean) => void;
  onHideAdultChange: (v: boolean) => void;
  onTestChime: () => void;
  onDelayChange: (ms: number) => void;
  onToggleLock: (enabled: boolean) => void;
  onSetPin: (pin: string) => void;
  onClearPin: () => void;
  onToggleBiometric: (enabled: boolean) => void;
  onAutoLockChange: (sec: number) => void;
  onSaveIntegrations: (fb: FirebaseClientConfig, turn: string, pushUrl: string, giphy: string) => void;
  onLockNow: () => void;
}

export function SettingsView(props: SettingsViewProps) {
  const [pinInput, setPinInput] = useState('');
  const [apiKey, setApiKey] = useState(props.firebaseConfig.apiKey);
  const [authDomain, setAuthDomain] = useState(props.firebaseConfig.authDomain);
  const [projectId, setProjectId] = useState(props.firebaseConfig.projectId);
  const [appId, setAppId] = useState(props.firebaseConfig.appId);
  const [turn, setTurn] = useState(props.turnEndpoint);
  const [pushUrl, setPushUrl] = useState(props.pushWorkerUrl);
  const [giphy, setGiphy] = useState(props.giphyKey);

  return (
    <>
      <section className="card">
        <h2>Theme &amp; Background</h2>
        <div className="swatch-grid">
          {THEME_PRESETS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`swatch-btn ${props.themeId === t.id ? 'active' : ''}`}
              style={{
                background: `radial-gradient(circle at top left, ${t.glowA}, ${t.bg} 78%)`
              }}
              onClick={() => props.onThemeChange(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="row">
          <label className="file-btn ghost small">
            🖼 Choose Background Photo
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) props.onPickCustomBg(f);
                e.target.value = '';
              }}
            />
          </label>
          {props.hasCustomBg && (
            <button className="ghost small" onClick={props.onClearCustomBg}>
              Reset Background
            </button>
          )}
        </div>
        {props.hasCustomBg && (
          <div>
            <div className="mono">Background darkness: {Math.round(props.bgDim * 100)}%</div>
            <input
              type="range"
              min={0.2}
              max={0.92}
              step={0.02}
              value={props.bgDim}
              onChange={(e) => props.onBgDimChange(Number(e.target.value))}
            />
          </div>
        )}
      </section>

      <section className="card">
        <h2>Display &amp; Audio</h2>
        <div className="toggle-row">
          <span>Dimmed date-night mode</span>
          <input type="checkbox" checked={props.dateNight} onChange={(e) => props.onDateNight(e.target.checked)} />
        </div>
        <div className="toggle-row">
          <span>Hide 18+ section (quick local privacy toggle)</span>
          <input type="checkbox" checked={props.hideAdultSection} onChange={(e) => props.onHideAdultChange(e.target.checked)} />
        </div>
        <div className="toggle-row">
          <span>Calm mode (stop animations &amp; vibration)</span>
          <input type="checkbox" checked={props.calmMode} onChange={(e) => props.onCalmMode(e.target.checked)} />
        </div>
        <div className="toggle-row">
          <span>Message chime sound (incoming notes &amp; secrets)</span>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="ghost small" onClick={props.onTestChime}>
              🔔 Test
            </button>
            <input type="checkbox" checked={props.msgChime} onChange={(e) => props.onMsgChimeChange(e.target.checked)} />
          </div>
        </div>
        <div className="toggle-row">
          <span>Real frequency heart bars (beta — turn OFF if lock-screen pauses)</span>
          <input type="checkbox" checked={props.liveFreqViz} onChange={(e) => props.onLiveFreqVizChange(e.target.checked)} />
        </div>
        <div>
          <div className="mono">Bluetooth earbud delay: {props.manualDelayMs} ms</div>
          <input
            type="range"
            min={-500}
            max={500}
            step={10}
            value={props.manualDelayMs}
            onChange={(e) => props.onDelayChange(Number(e.target.value))}
          />
        </div>
        <p className="muted">
          Lock-screen tip (OnePlus / Motorola): set <strong>Chrome → App info → Battery → Unrestricted</strong> so Android doesn’t stop background playback.
        </p>
      </section>

      <section className="card">
        <h2>App Lock (PIN &amp; Fingerprint)</h2>
        <div className="toggle-row">
          <span>Lock whole app</span>
          <input
            type="checkbox"
            checked={props.lockEnabled && props.hasPin}
            disabled={!props.hasPin}
            onChange={(e) => props.onToggleLock(e.target.checked)}
          />
        </div>
        <p className="muted">
          {props.hasPin
            ? 'Turn the toggle ON/OFF anytime without losing your saved PIN. Music keeps playing while locked. Soft UI gate — websites cannot block OS screenshots or recents thumbnails.'
            : 'Set a 4–8 digit PIN below to enable App Lock. Stored as a salted PBKDF2-SHA256 hash on this phone only.'}
        </p>
        <div className="row">
          <input
            type="password"
            inputMode="numeric"
            placeholder={props.hasPin ? 'New 4–8 digit PIN' : 'Set 4–8 digit PIN'}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <button
            className="small"
            disabled={pinInput.length < 4}
            onClick={() => {
              props.onSetPin(pinInput);
              setPinInput('');
            }}
          >
            {props.hasPin ? 'Change PIN' : 'Save & Enable'}
          </button>
        </div>
        {props.hasPin && (
          <>
            {props.biometricSupported && (
              <div className="toggle-row">
                <span>Fingerprint / Face unlock (with PIN backup)</span>
                <input
                  type="checkbox"
                  checked={props.biometricEnabled}
                  onChange={(e) => props.onToggleBiometric(e.target.checked)}
                />
              </div>
            )}
            {props.lockEnabled && (
              <div className="row between" style={{ gap: 8 }}>
                <span className="muted" style={{ margin: 0 }}>Auto-lock on leave</span>
                <select
                  value={props.autoLockSec}
                  onChange={(e) => props.onAutoLockChange(Number(e.target.value))}
                  style={{ width: 'auto', minWidth: 145 }}
                >
                  <option value={0}>Immediately</option>
                  <option value={30}>After 30 seconds</option>
                  <option value={120}>After 2 minutes</option>
                  <option value={-1}>Only on reopen</option>
                </select>
              </div>
            )}
            <div className="row">
              {props.lockEnabled && (
                <button className="ghost small" onClick={props.onLockNow}>
                  🔒 Lock Now
                </button>
              )}
              <button className="danger small" onClick={props.onClearPin}>
                Remove Lock &amp; PIN
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card">
        <h2>Optional Free Integrations (public client keys only)</h2>
        <p className="muted">
          Never put private TURN secrets in the app. All fields can stay blank for copy-paste zero-server mode.
        </p>
        <h3>Firebase Spark (signaling only)</h3>
        <input type="text" placeholder="apiKey" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        <input type="text" placeholder="authDomain" value={authDomain} onChange={(e) => setAuthDomain(e.target.value)} />
        <input type="text" placeholder="projectId" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        <input type="text" placeholder="appId" value={appId} onChange={(e) => setAppId(e.target.value)} />
        <h3>TURN credentials URL (required when far apart on mobile data)</h3>
        <p className="muted">
          Free no-card option: create a free account at metered.ca and paste your TURN credentials API URL here (returns JSON array of iceServers).
        </p>
        <input
          type="text"
          placeholder="https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=..."
          value={turn}
          onChange={(e) => setTurn(e.target.value)}
        />
        <h3>Push Worker URL (optional free no-card wakeup alerts)</h3>
        <p className="muted">
          Deploy worker/push-worker.js on Cloudflare Workers free plan (no card; see docs/PUSH_SETUP.md) for innocent “Music · Tap to open” alerts when the app is closed.
        </p>
        <input
          type="text"
          placeholder="https://couplemusic-push.YOURNAME.workers.dev"
          value={pushUrl}
          onChange={(e) => setPushUrl(e.target.value)}
        />
        <h3>GIPHY public client key (optional, never used for 18+)</h3>
        <input type="text" placeholder="GIPHY API key" value={giphy} onChange={(e) => setGiphy(e.target.value)} />
        <button
          onClick={() =>
            props.onSaveIntegrations(
              { apiKey: apiKey.trim(), authDomain: authDomain.trim(), projectId: projectId.trim(), appId: appId.trim() },
              turn.trim(),
              pushUrl.trim(),
              giphy.trim()
            )
          }
        >
          Save Settings
        </button>
      </section>

      <section className="card">
        <h2>What Leaves Your Phones</h2>
        <p className="mono">
          • STUN (`stun.l.google.com:19302`): sees your IP address to establish direct P2P.
          <br />• Default signaling (`0.peerjs.com`): sees only temporary room ID, SDP handshake, and IP. Zero songs/photos/secrets.
          <br />• Optional Firebase Spark (if enabled in Settings): replaces PeerJS using your own anon UIDs, ephemeral ECDH keys, and temporary SDP signaling (deleted after connect).
          <br />• Optional TURN relay (if enabled): relays encrypted WebRTC packets when direct P2P fails.
          <br />• Optional GIPHY (if enabled &amp; you search): search query text only. Never used for 18+.
          <br />• Optional Push Worker (if configured): sends empty wakeup pings only — shows neutral “Music · Tap to open” text. Zero messages/songs/photos.
          <br />• Watch Together (only when you open a link): video loads directly from the pasted website (that website sees your IP &amp; URL).
          <br />• Everything else (MP3/M4A/FLAC, secret messages, memories, stickers, 18+ items): travels phone-to-phone over WebRTC DTLS + AES-GCM encryption and stays in IndexedDB.
          <br />• Zero analytics, ads, tracking, or microphone access.
        </p>
      </section>
    </>
  );
}
