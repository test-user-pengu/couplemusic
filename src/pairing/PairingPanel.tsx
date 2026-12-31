import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { PeerRole } from '../connection/peerClient';
import type { IceDiagnostics } from '../connection/peerJsTransport';

import { normalizeRoomCode } from '../connection/peerJsTransport';
interface PairingPanelProps {
  role: PeerRole;
  status: string;
  channelState: RTCDataChannelState | 'closed';
  firebaseEnabled: boolean;
  roomCode: string;
  shareUrl: string;
  localToken: string;
  safetyCode: string;
  safetyConfirmed: boolean;
  partnerConfirmed: boolean;
  dtlsLocal: string | null;
  dtlsRemote: string | null;
  paired: boolean;
  pushWorkerUrl: string;
  pushEnabled: boolean;
  iceDiag: IceDiagnostics | null;
  forceRelay: boolean;
  onToggleForceRelay: (v: boolean) => void;
  onQuickConnect: () => void;
  onPingPartner: () => void;
  onEnablePush: () => void;
  onCreateSimpleRoom: () => void;
  onJoinSimpleRoom: (code: string) => void;
  onCreateFirebaseRoom: () => void;
  onJoinFirebaseRoom: (code: string) => void;
  onCreateManualOffer: () => void;
  onAcceptManualOffer: (token: string) => void;
  onApplyManualAnswer: (token: string) => void;
  onConfirmSafety: () => void;
  onUnpair: () => void;
  onCopy: (text: string, label?: string) => void;
  onShareLink: (url: string, code: string) => void;
  onPaste: () => Promise<string>;
}

export function PairingPanel(props: PairingPanelProps) {
  const [joinCode, setJoinCode] = useState('');
  const [remoteToken, setRemoteToken] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const payload = props.shareUrl || (props.roomCode ? `CM:${props.roomCode}` : '');
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(payload, { width: 190, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [props.shareUrl, props.roomCode]);

  const handleJoin = () => {
    const clean = normalizeRoomCode(joinCode);
    if (!clean) return;
    if (props.firebaseEnabled) props.onJoinFirebaseRoom(clean);
    else props.onJoinSimpleRoom(clean);
  };

  return (
    <>
      {props.paired && props.roomCode ? (
        <section className="card">
          <h2>1-Tap Connect (Only You Two)</h2>
          <p className="muted">
            Status: <strong>{props.status}</strong> · {props.channelState === 'open' ? '🟢 Connected' : '⚪ Offline'}
          </p>
          <p className="mono">
            🔒 Device-locked: any 3rd device is automatically rejected. No room codes needed.
          </p>
          <button
            style={{ padding: '14px 16px', fontSize: '1rem' }}
            onClick={props.onQuickConnect}
            disabled={props.channelState === 'open'}
          >
            {props.channelState === 'open' ? '🟢 Connected Together' : '💚 Connect Now'}
          </button>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button
              className="ghost"
              style={{ flex: 1 }}
              onClick={props.onPingPartner}
            >
              🔔 Ping Partner
            </button>
            {props.pushWorkerUrl.trim() && !props.pushEnabled && (
              <button className="ghost small" onClick={props.onEnablePush}>
                Enable Alerts
              </button>
            )}
          </div>
          {!props.pushWorkerUrl.trim() && (
            <span className="mono">
              Tip: add your free no-card Cloudflare Push Worker URL in More → Settings for closed-app wakeup alerts (shows neutral text: “Music · Tap to open”).
            </span>
          )}
          <div className="toggle-row" style={{ marginTop: 4 }}>
            <span className="muted">Force TURN relay (fixes stubborn NATs)</span>
            <input
              type="checkbox"
              checked={props.forceRelay}
              onChange={(e) => props.onToggleForceRelay(e.target.checked)}
            />
          </div>
          {props.iceDiag && (
            <p className="mono">
              ICE: {props.iceDiag.serverCount} servers (TURN: {props.iceDiag.hasTurn ? 'YES' : 'NO'}) · host={props.iceDiag.host} srflx={props.iceDiag.srflx} relay={props.iceDiag.relay}
              {props.iceDiag.lastError ? ` · ${props.iceDiag.lastError}` : ''}
            </p>
          )}
        </section>
      ) : (
        <section className="card">
          <h2>One-Time Pairing</h2>
          <p className="muted">
            Pair once — after that, codes disappear and only your two phones can connect with 1 tap.
            <br />
            Status: <strong>{props.status}</strong> · {props.channelState === 'open' ? '🟢 Live' : '⚪ Not connected'}
          </p>

          <button
            style={{ padding: '13px 16px', fontSize: '0.96rem' }}
            onClick={props.firebaseEnabled ? props.onCreateFirebaseRoom : props.onCreateSimpleRoom}
          >
            {props.roomCode && props.role === 'A' ? '✨ New Room Code' : '✨ Create Room & Link'}
          </button>

          {props.roomCode && (
            <>
              <div className="safety-box" style={{ fontSize: '1.35rem', letterSpacing: '3px' }}>
                {props.roomCode}
              </div>
              {qrDataUrl && (
                <div className="qr-wrap">
                  <img src={qrDataUrl} alt="Scan to join room" width={190} height={190} />
                </div>
              )}
              <p className="muted" style={{ textAlign: 'center' }}>
                Partner scans QR with phone camera, taps the link, or enters the code.
              </p>
              <div className="row" style={{ justifyContent: 'center' }}>
                {props.shareUrl && (
                  <button onClick={() => props.onShareLink(props.shareUrl, props.roomCode)}>
                    📤 Share Link
                  </button>
                )}
                {props.shareUrl && (
                  <button className="ghost" onClick={() => props.onCopy(props.shareUrl, 'Link copied')}>
                    Copy Link
                  </button>
                )}
                <button className="ghost" onClick={() => props.onCopy(props.roomCode, 'Room code copied')}>
                  Copy Code
                </button>
              </div>
            </>
          )}

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <h3>Or join partner’s room</h3>
            <div className="row" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Enter 6-char code or paste link"
                value={joinCode}
                onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                style={{ flex: 1, letterSpacing: '2px', fontWeight: 600 }}
              />
              <button disabled={joinCode.length < 4} onClick={handleJoin}>
                Join
              </button>
            </div>
            <p className="mono">
              Signaling: {props.firebaseEnabled ? 'Your Firebase Spark project' : 'Zero-setup P2P room (PeerJS)'}
              {props.iceDiag && (
                <>
                  <br />
                  ICE: {props.iceDiag.serverCount} servers (TURN: {props.iceDiag.hasTurn ? 'YES' : 'NO'}) · host={props.iceDiag.host} srflx={props.iceDiag.srflx} relay={props.iceDiag.relay}
                  {props.iceDiag.lastError ? ` · ${props.iceDiag.lastError}` : ''}
                </>
              )}
            </p>
            <div className="toggle-row" style={{ marginTop: 6 }}>
              <span className="muted">Force TURN relay (fixes stubborn NATs)</span>
              <input
                type="checkbox"
                checked={props.forceRelay}
                onChange={(e) => props.onToggleForceRelay(e.target.checked)}
              />
            </div>
          </div>
        </section>
      )}

      {(props.safetyCode || props.paired) && (
        <section className="card">
          <h2>Safety Code</h2>
          {props.safetyCode && (
            <>
              <p className="muted">Verify both phones show the same code:</p>
              <div className="safety-box">{props.safetyCode}</div>
              <div className="row between">
                <span className="mono">
                  You: {props.safetyConfirmed ? 'Confirmed' : 'Pending'} · Partner:{' '}
                  {props.partnerConfirmed ? 'Confirmed' : 'Pending'}
                </span>
                {!props.safetyConfirmed && (
                  <button className="small" onClick={props.onConfirmSafety}>
                    Codes Match
                  </button>
                )}
              </div>
            </>
          )}
          <div className="mono">
            Local DTLS: {props.dtlsLocal ?? '-'}
            <br />
            Remote DTLS: {props.dtlsRemote ?? '-'}
          </div>
          <div className="row">
            <button className="danger small" onClick={props.onUnpair}>
              Unpair / Leave Room
            </button>
          </div>
        </section>
      )}

      <details className="card">
        <summary style={{ cursor: 'pointer', fontSize: '0.84rem', color: 'var(--muted)' }}>
          Advanced: offline manual SDP copy-paste
        </summary>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="ghost small" onClick={props.onCreateManualOffer}>
            Create Offer
          </button>
        </div>
        {props.localToken && (
          <>
            <textarea readOnly value={props.localToken} />
            <button className="ghost small" onClick={() => props.onCopy(props.localToken, 'Code copied')}>
              Copy Offer/Answer
            </button>
          </>
        )}
        <textarea
          value={remoteToken}
          onChange={(e) => setRemoteToken(e.target.value)}
          placeholder="Paste partner Offer or Answer"
        />
        <div className="row">
          <button
            className="ghost small"
            onClick={() => void props.onPaste().then((t) => t && setRemoteToken(t))}
          >
            Paste
          </button>
          <button
            className="ghost small"
            disabled={!remoteToken.trim()}
            onClick={() => props.onAcceptManualOffer(remoteToken)}
          >
            Accept Offer
          </button>
          <button
            className="ghost small"
            disabled={!remoteToken.trim()}
            onClick={() => props.onApplyManualAnswer(remoteToken)}
          >
            Apply Answer
          </button>
        </div>
      </details>
    </>
  );
}
