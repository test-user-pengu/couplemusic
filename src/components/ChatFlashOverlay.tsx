import type { ChatAnimId } from '../fun/themes';

export interface FlashChatMessage {
  id: string;
  from: 'you' | 'partner';
  text: string;
  anim: ChatAnimId;
  imageUrl?: string;
}

interface ChatFlashOverlayProps {
  messages: FlashChatMessage[];
  calmMode: boolean;
}

export function ChatFlashOverlay({ messages, calmMode }: ChatFlashOverlayProps) {
  if (messages.length === 0) return null;
  return (
    <div className="chat-flash-layer" aria-live="polite">
      {messages.map((m) => (
        <div
          key={m.id}
          className={`chat-flash-bubble ${m.from === 'partner' ? 'partner' : 'you'} ${
            calmMode ? 'calm-static' : `anim-${m.anim}`
          }`}
        >
          <span className="chat-flash-tag">{m.from === 'partner' ? '💗 Partner' : 'You'}</span>
          {m.imageUrl && (
            <img
              src={m.imageUrl}
              alt=""
              style={{ maxWidth: 132, maxHeight: 132, objectFit: 'contain', borderRadius: 10, margin: '2px auto' }}
            />
          )}
          {m.text && <span className="chat-flash-text">{m.text}</span>}
        </div>
      ))}
    </div>
  );
}
