import type { ChatAnimId } from '../fun/themes';

export interface FlashChatMessage {
  id: string;
  from: 'you' | 'partner';
  text: string;
  anim: ChatAnimId;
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
          <span className="chat-flash-text">{m.text}</span>
        </div>
      ))}
    </div>
  );
}
