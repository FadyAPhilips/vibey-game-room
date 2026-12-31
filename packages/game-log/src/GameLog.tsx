import type { BoardChat } from '@vibey/engine';
import { type FormEvent, type ReactNode, useState } from 'react';
import './game-log.css';

export interface LogLine {
  /** Counts up through the match. */
  id: number;
  text: ReactNode;
}

/** What happened in a match, with what players wrote in between. */
export function GameLog({
  lines,
  chat,
  tag,
  className = '',
}: {
  /** Oldest first. */
  lines: LogLine[];
  chat: BoardChat;
  /** The name of whoever wrote a message. */
  tag: (seat: number) => ReactNode;
  className?: string;
}) {
  // Newest first here and turned around by the styles, which keeps it scrolled to the end.
  const all = [
    ...lines.map(({ id, text }) => ({ after: id, key: `log ${id}`, text, isChat: false })),
    ...chat.messages.map(({ id, seat, text, after }) => ({
      after,
      key: `chat ${id}`,
      text: (
        <>
          {tag(seat)} {text}
        </>
      ),
      isChat: true,
    })),
  ].sort((a, b) => a.after - b.after);
  return (
    <section aria-label="Game log" className={`game-log ${className}`}>
      <h3>Game log</h3>
      {all.length === 0 && <p>Nothing has happened yet.</p>}
      <ol>
        {all.toReversed().map(({ key, text, isChat }) => (
          <li key={key} className={isChat ? 'said' : undefined}>
            {text}
          </li>
        ))}
      </ol>
      {chat.canWrite && <ChatBox chat={chat} latest={lines.at(-1)?.id ?? 0} />}
    </section>
  );
}

function ChatBox({ chat, latest }: { chat: BoardChat; latest: number }) {
  const [text, setText] = useState('');
  async function send(event: FormEvent) {
    event.preventDefault();
    const written = text.trim();
    if (!written) return;
    // Cleared at once, so that the next message can be typed. It comes back if this one fails.
    setText('');
    if (!(await chat.send(written, latest))) setText((newer) => newer || written);
  }
  return (
    <form onSubmit={send}>
      <input
        aria-label="Message"
        placeholder="Say something"
        maxLength={200}
        autoComplete="off"
        enterKeyHint="send"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" aria-label="Send" title="Send">
        ➤
      </button>
      {chat.problem && <small role="alert">{chat.problem}</small>}
    </form>
  );
}
