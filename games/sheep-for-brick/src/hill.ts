import { pointsOf, shownPointsOf } from './awards.ts';
import type { State } from './index.ts';
import { addToLog } from './log.ts';

/** Whether this seat has reached the target with more points than anyone else. */
function leads(state: State, seat: number, rival: (seat: number) => number) {
  const points = pointsOf(state, seat);
  return (
    points >= state.target &&
    state.hands.every((_, other) => other === seat || rival(other) < points)
  );
}

/**
 * King of the hill: whoever reaches the target with a clear lead is king, and their points are shown.
 * Rivals' secret points don't count yet, because that would give them away.
 */
export function crown(state: State) {
  const { turn, king } = state;
  if (king === turn) return;
  const known = (seat: number) =>
    seat === king ? pointsOf(state, seat) : shownPointsOf(state, seat);
  if (!leads(state, turn, known)) return;
  state.king = turn;
  addToLog(state, { type: 'king', seat: turn, points: pointsOf(state, turn) });
}

/** Called as a turn starts. A full round has passed for the king, who now wins or loses the crown. */
export function judgeKing(state: State) {
  const { king, turn } = state;
  if (king !== turn) return;
  if (leads(state, turn, (seat) => pointsOf(state, seat))) state.winner = turn;
  else {
    state.king = null;
    addToLog(state, { type: 'dethroned', seat: turn });
  }
}
