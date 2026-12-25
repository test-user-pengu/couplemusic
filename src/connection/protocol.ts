import type { PlaylistState, TrackMeta } from '../library/db';
import type { EncryptedBox } from '../security/crypto';
import type { GestureId } from '../fun/gestures';
import type { ChatAnimId } from '../fun/themes';
import type { RpsChoice, TttState, C4State, MemoryGameState, LoveDiceRoll } from '../games/gameLogic';
import type { DoodleSegment } from '../components/DoodleGame';
import type { SyncState } from '../sync/syncEngine';
import type { WatchQueueItem, YouTubeSyncState } from '../watch/youtube';

export type TrackSummary = Omit<TrackMeta, 'hasLocalBlob' | 'partnerHas' | 'addedBy'>;

export type P2PMessage =
  // Pairing & security handshake
  | { type: 'hello'; pubKeyJwk: JsonWebKey; dtlsFingerprint: string | null }
  | { type: 'safety-confirm'; ok: boolean }
  | { type: 'unpair' }
  // Sync clock & playback
  | { type: 'ping'; id: number; t1: number }
  | { type: 'pong'; id: number; t1: number; t2: number; t3: number }
  | { type: 'state'; state: SyncState }
  | { type: 'playlist'; playlist: PlaylistState }
  | { type: 'buffering'; buffering: boolean }
  // Library catalog
  | { type: 'catalog'; tracks: TrackSummary[] }
  | { type: 'dedication'; hash: string; text: string }
  // Chunked transfer control (binary frames carry raw chunk bytes)
  | { type: 'xfer-req'; hash: string; startChunk: number; chunkSize: number }
  | { type: 'xfer-meta'; hash: string; totalSize: number; chunkSize: number; mime: string; totalChunks: number }
  | { type: 'xfer-done'; hash: string }
  | { type: 'xfer-err'; hash: string; reason: string }
  // Couple fun (E2E encrypted where private)
  | { type: 'chat'; id: string; anim: ChatAnimId; box?: EncryptedBox; text?: string; createdAt: number }
  | { type: 'emoji'; emoji: string }
  | { type: 'gesture'; id: GestureId }
  | { type: 'secret'; id: string; box: EncryptedBox; createdAt: number }
  | { type: 'memory'; id: string; date: string; box: EncryptedBox; createdAt: number }
  | { type: 'sticker'; id: string; name: string; pack?: string; mime: string; adult: boolean; box: EncryptedBox; createdAt: number }
  | { type: 'sticker-flash'; id: string; adult: boolean }
  | { type: 'giphy'; url: string; title: string }
  // Private 18+ dual consent + remote delete
  | { type: 'adult-toggle'; enabled: boolean }
  | { type: 'delete-item'; scope: 'secret' | 'memory' | 'sticker'; id: string }
  // YouTube Watch Together
  | { type: 'yt-state'; state: YouTubeSyncState }
  | { type: 'yt-queue'; items: WatchQueueItem[] }
  // Synced mini-games
  | { type: 'game-ttt'; state: TttState }
  | { type: 'game-rps-pick'; choice: RpsChoice }
  | { type: 'game-rps-reset' }
  | { type: 'game-tod'; kind: 'Truth' | 'Dare'; text: string; spicy: boolean; forPlayer?: 'A' | 'B'; custom?: boolean }
  | { type: 'game-tod-result'; completed: boolean; nextTurn: 'A' | 'B'; score: { a: number; b: number } }
  | { type: 'game-tod-custom'; items: Array<{ id: string; kind: 'Truth' | 'Dare'; text: string }> }
  | { type: 'game-tot-pick'; idx: number; pick: 'a' | 'b' }
  | { type: 'game-tot-next'; idx: number }
  | { type: 'game-c4'; state: C4State }
  | { type: 'game-mem'; state: MemoryGameState }
  | { type: 'game-likely-pick'; idx: number; pick: 'A' | 'B' }
  | { type: 'game-likely-next'; idx: number }
  | { type: 'game-doodle-start'; word: string }
  | { type: 'game-doodle-seg'; seg: DoodleSegment }
  | { type: 'game-doodle-clear' }
  | { type: 'game-doodle-guess'; guess: string }
  | { type: 'game-dice'; roll: LoveDiceRoll }
  | { type: 'game-punish'; game: string; box?: EncryptedBox; text?: string }
  | { type: 'game-punish-done' };

export function parseP2PMessage(raw: string): P2PMessage | null {
  try {
    const obj = JSON.parse(raw) as { type?: unknown };
    if (!obj || typeof obj.type !== 'string') return null;
    return obj as P2PMessage;
  } catch {
    return null;
  }
}
