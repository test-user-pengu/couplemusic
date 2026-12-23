import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { PeerRole } from '../connection/peerClient';

interface PairingPanelProps {
  role: PeerRole;
  status: string;
  channelState: RTCDataChannelState | 'closed';
  firebaseEnabled: boolean;
  roomCode: string;
  localToken: string;
  safetyCode: string;
  safetyConfirmed: boolean;
  partnerConfirmed: boolean;
  dtlsLocal: string | null;
  dtlsRemote: string | null;
  paired: boolean;
  onCreateFirebaseRoom: () => void;
  onJoinFirebaseRoom: (code: string) => void;
  onCreateManualOffer: () => void;
  onAcceptManualOffer: (token: string) => void;
  onApplyManualAnswer: (token: string) => void;
  onConfirmSafety: () => void;
  onUnpair: () => void;
  onCopy: (text: string) => void;
  onPaste: () => Promise<string>;
}

export function PairingPanel(props: PairingPanelProps) {
  const [joinCode, setJoinCode] = useState('');
  const [remoteToken, setRemoteToken] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const payload = props.roomCode ? `CM:${props.roomCode}` : '';
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(payload, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [props.roomCode]);

  return (
    <>
      <section className="card">
        <h2>Pair &amp; Connect</h2>
        <p className="muted">
          Status: <strong>{props.status}</strong> · DataChannel: <strong>{props.channelState}</strong> · Role:{' '}
          <strong>Phone {props.role}</strong>
        </p>

        {props.firebaseEnabled ? (
          <>
            <h3>Firebase Room (10-min one-time code / QR)</h3>
            <div className="row">
              <button onClick={props.onCreateFirebaseRoom}>Phone A: New Pairing Code</button>
            </div>
            {props.roomCode && (
              <>
                <div className="safety-box">{props.roomCode}</div>
                {qrDataUrl && (
                  <div className="qr-wrap">
                    <img src={qrDataUrl} alt="Pairing QR" width={180} height={180} />
                  </div>
                )}
                <div className="row">
                  <button className="ghost small" onClick={() => props.onCopy(props.roomCode)}>
                    Copy Code
                  </button>
                  <span className="muted">Expires in 10 min · 3rd device rejected</span>
                </div>
              </>
            )}
            <div className="row">
              <input
                type="text"
                placeholder="Enter 8-char room code (or paste CM:...)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/^CM:/i, '').toUpperCase().trim())}
              />
              <button
                disabled={joinCode.length < 4}
                onClick={() => props.onJoinFirebaseRoom(joinCode)}
              >
                Phone B: Join
              </button>
            </div>
          </>
        ) : (
          <p className="warn-text">
            Firebase is not configured (optional). Use copy-paste pairing below, or add your free Spark config in Settings.
          </p>
        )}
      </section>

      <section className="card">
        <h2>Direct Copy-Paste Connect (zero server)</h2>
        <div className="row">
          <button onClick={props.onCreateManualOffer}>Phone A: Create Offer</button>
        </div>
        {props.localToken && (
          <>
            <textarea readOnly value={props.localToken} />
            <div className="row">
              <button className="small" onClick={() => props.onCopy(props.localToken)}>
                Copy My Code
              </button>
              <span className="mono">{props.localToken.length} chars</span>
            </div>
          </>
        )}
        <textarea
          value={remoteToken}
          onChange={(e) => setRemoteToken(e.target.value)}
          placeholder="Paste partner Offer or Answer code"
        />
        <div className="row">
          <button
            className="ghost small"
            onClick={() => void props.onPaste().then((t) => t && setRemoteToken(t))}
          >
            Paste
          </button>
          <button
            className="small"
            disabled={!remoteToken.trim()}
            onClick={() => props.onAcceptManualOffer(remoteToken)}
          >
            Phone B: Accept
          </button>
          <button
            className="small"
            disabled={!remoteToken.trim()}
            onClick={() => props.onApplyManualAnswer(remoteToken)}
          >
            Phone A: Connect
          </button>
        </div>
      </section>

      {(props.safetyCode || props.paired) && (
        <section className="card">
          <h2>Safety Code Verification</h2>
          {props.safetyCode && (
            <>
              <p className="muted">Confirm these 6 groups match on BOTH phones:</p>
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
              Unpair &amp; Reset Room
            </button>
          </div>
        </section>
      )}
    </>
  );
}
