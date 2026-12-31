import type { ChatMessage } from '@vibey/protocol';
import { limitEach, Refusal } from '../http.ts';

const LONGEST_MESSAGE = 200;
/** In each room. All of them are sent to whoever opens it. */
const MOST_MESSAGES = 100;

/**
 * What players write during a match. Kept in memory for as long as the room exists, so it costs the
 * database nothing. A restart of the server forgets it.
 */
export function createChat() {
  const rooms = new Map<string, ChatMessage[]>();
  const limit = limitEach(8, 10_000, "You're writing too fast. Wait a few seconds.");
  let lastId = 0;

  return {
    messagesIn: (code: string) => rooms.get(code) ?? [],

    say(code: string, playerId: string, input: unknown): ChatMessage {
      const { matchId, text, after } = (input ?? {}) as Record<string, unknown>;
      const isValid = typeof matchId === 'string' && matchId.length <= 64;
      if (!isValid || typeof text !== 'string' || !Number.isSafeInteger(after)) {
        throw new Refusal(400, 'Invalid message.');
      }
      const written = text.replace(/\s+/g, ' ').trim();
      if (!written) throw new Refusal(400, 'Write something first.');
      if (written.length > LONGEST_MESSAGE) {
        throw new Refusal(400, `Use at most ${LONGEST_MESSAGE} characters.`);
      }
      limit(playerId);
      const message = { id: ++lastId, matchId, playerId, text: written, after: Number(after) };
      rooms.set(code, [...(rooms.get(code) ?? []), message].slice(-MOST_MESSAGES));
      return message;
    },

    forget: (code: string) => rooms.delete(code),
  };
}
