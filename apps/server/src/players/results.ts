import type { Game } from '@vibey/engine';
import type { Outcome } from '@vibey/protocol';
import type { Tx } from '../db/index.ts';
import { type match, result, resultPlayer } from '../db/schema.ts';

/** Keeps what profiles need to know about a match that just ended. */
export async function saveResult(
  tx: Tx,
  game: Game | undefined,
  ended: typeof match.$inferSelect & { endedAt: Date },
  /** Everyone who stayed until the end. */
  stayed: string[],
) {
  if (!game) return;
  const { id, gameId, startedAt, endedAt, leftBy, seats, state } = ended;
  const winners = game.winners(state);
  const scores = winners && game.scores?.(state);
  const stats = winners && game.statsFor?.(state);
  const outcomeOf = (userId: string, seat: number): Outcome => {
    if (!winners) return 'unfinished';
    if (!stayed.includes(userId)) return 'left';
    if (winners.length === 0) return 'draw';
    return winners.includes(seat) ? 'won' : 'lost';
  };
  await tx.insert(result).values({ id, gameId, startedAt, endedAt, leftBy });
  await tx.insert(resultPlayer).values(
    seats.map((userId, seat) => ({
      resultId: id,
      seat,
      userId,
      outcome: outcomeOf(userId, seat),
      score: scores?.[seat] ?? null,
      stats: stats?.[seat] ?? {},
    })),
  );
}
