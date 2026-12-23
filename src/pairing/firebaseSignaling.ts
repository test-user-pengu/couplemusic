import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  type Firestore,
  type Unsubscribe
} from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface RoomDoc {
  peerA: string;
  peerB: string | null;
  pubKeyA: JsonWebKey;
  pubKeyB: JsonWebKey | null;
  expiresAt: number;
  createdAt: number;
}

export interface SignalDoc {
  from: string;
  kind: 'offer' | 'answer' | 'restart';
  sdp: string;
  ts: number;
}

export function getEnvFirebaseConfig(): FirebaseClientConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

export function isValidFirebaseConfig(cfg: FirebaseClientConfig | null): cfg is FirebaseClientConfig {
  return Boolean(cfg && cfg.apiKey.trim() && cfg.authDomain.trim() && cfg.projectId.trim() && cfg.appId.trim());
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(rand)
    .map((b) => chars[b % chars.length])
    .join('');
}

export class FirebaseSignaling {
  private app: FirebaseApp;
  private auth: Auth;
  private db: Firestore;
  private unsub: Unsubscribe | null = null;

  constructor(config: FirebaseClientConfig) {
    const name = `cm-${config.projectId}`;
    this.app = getApps().find((a) => a.name === name) ?? initializeApp(config, name);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
  }

  async ensureSignedIn(): Promise<string> {
    if (this.auth.currentUser) return this.auth.currentUser.uid;
    const cred = await signInAnonymously(this.auth);
    return cred.user.uid;
  }

  async createRoom(roomId: string, pubKeyA: JsonWebKey): Promise<RoomDoc> {
    const uid = await this.ensureSignedIn();
    const now = Date.now();
    const room: RoomDoc = {
      peerA: uid,
      peerB: null,
      pubKeyA,
      pubKeyB: null,
      createdAt: now,
      expiresAt: now + 10 * 60 * 1000 // 10 minutes
    };
    await setDoc(doc(this.db, 'rooms', roomId), room);
    return room;
  }

  async joinRoom(roomId: string, pubKeyB: JsonWebKey): Promise<RoomDoc> {
    const uid = await this.ensureSignedIn();
    const ref = doc(this.db, 'rooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Pairing room not found or expired.');
    }
    const data = snap.data() as RoomDoc;
    if (data.peerB && data.peerB !== uid && data.peerA !== uid) {
      throw new Error('This room already has 2 paired devices (3rd device rejected).');
    }
    if (!data.peerB && Date.now() > data.expiresAt && data.peerA !== uid) {
      throw new Error('Pairing code expired (10 min limit). Generate a new one on Phone A.');
    }
    if (data.peerA !== uid && !data.peerB) {
      await updateDoc(ref, { peerB: uid, pubKeyB });
      return { ...data, peerB: uid, pubKeyB };
    }
    return data;
  }

  watchRoom(roomId: string, onUpdate: (room: RoomDoc | null) => void): () => void {
    return onSnapshot(doc(this.db, 'rooms', roomId), (snap) => {
      onUpdate(snap.exists() ? (snap.data() as RoomDoc) : null);
    });
  }

  async publishSignal(roomId: string, kind: SignalDoc['kind'], sdp: string): Promise<void> {
    const uid = await this.ensureSignedIn();
    const signalId = `${kind}-${uid}`;
    const payload: SignalDoc = { from: uid, kind, sdp, ts: Date.now() };
    await setDoc(doc(this.db, 'rooms', roomId, 'signals', signalId), payload);
  }

  watchSignals(roomId: string, myUid: string, onSignal: (sig: SignalDoc) => void): void {
    this.stopWatchingSignals();
    const seen = new Map<string, number>();
    this.unsub = onSnapshot(collection(this.db, 'rooms', roomId, 'signals'), (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added' && change.type !== 'modified') return;
        const sig = change.doc.data() as SignalDoc;
        if (sig.from === myUid) return;
        if (seen.get(change.doc.id) === sig.ts) return;
        seen.set(change.doc.id, sig.ts);
        onSignal(sig);
      });
    });
  }

  stopWatchingSignals(): void {
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
  }

  async deleteSignals(roomId: string): Promise<void> {
    const col = collection(this.db, 'rooms', roomId, 'signals');
    const snap = await getDocs(col);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }

  async deleteRoom(roomId: string): Promise<void> {
    await this.deleteSignals(roomId);
    await deleteDoc(doc(this.db, 'rooms', roomId));
  }
}
