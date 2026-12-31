import { type BoardChat, SPECTATOR } from '@vibey/engine';
import type { MatchView } from '@vibey/protocol';
import { useState } from 'react';
import type { useLiveRoom } from './useLiveRoom.ts';

/** The chat of one match, for its board, and how much of it the player hasn't seen. */
export function useChat(
  { messages, say }: Pick<ReturnType<typeof useLiveRoom>, 'messages' | 'say'>,
  match: MatchView | undefined,
  isShown: boolean,
) {
  const [problem, setProblem] = useState('');
  const [seenId, setSeenId] = useState(0);
  const written = messages.filter(({ matchId }) => matchId === match?.id);
  const lastId = written.at(-1)?.id ?? 0;
  if (isShown && lastId > seenId) setSeenId(lastId);
  const seatOf = (playerId: string) => match?.players.findIndex(({ id }) => id === playerId) ?? -1;

  const chat: BoardChat = {
    messages: written.map(({ id, playerId, text, after }) => ({
      id,
      seat: seatOf(playerId),
      text,
      after,
    })),
    canWrite: match !== undefined && match.seat !== SPECTATOR,
    problem,
    async send(text, after) {
      const wrong = match ? await say({ matchId: match.id, text, after }) : null;
      setProblem(wrong ?? '');
      return wrong === null;
    },
  };
  return { chat, unread: isShown ? 0 : written.filter(({ id }) => id > seenId).length };
}
