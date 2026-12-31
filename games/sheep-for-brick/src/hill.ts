import { pointsOf, revealPoints, shownPointsOf } from './awards.ts';
import type { State } from './index.ts';
import { addToLog } from './log.ts';

/** Shows a player's secret points for good, and tells everyone if there were any. */
function reveal(state: State, seat: number) {
  const count = revealPoints(state, seat);
  if (count > 0) addToLog(state, { type: 'reveal', seat, count, points: pointsOf(state, seat) });
}

/**
 * King of the hill: whoever reaches the target with a clear lead is king. Their secret points are
 * shown, and also if they only reach a tie. Those of their rivals don't count yet, because that would
 * give them away.
 */
export function crown(state: State) {
  const { turn, king, hands } = state;
  // The king has no secrets, whatever they buy.
  if (king === turn) {
    revealPoints(state, turn);
    return;
  }
  const points = pointsOf(state, turn);
  const rivals = [...hands.keys()].filter((seat) => seat !== turn);
  const best = Math.max(
    ...rivals.map((seat) => (seat === king ? pointsOf : shownPointsOf)(state, seat)),
  );
  if (points < state.target || points < best) return;
  if (points === best) {
    reveal(state, turn);
    return;
  }
  revealPoints(state, turn);
  state.king = turn;
  addToLog(state, { type: 'king', seat: turn, points });
}

/** Called as a turn starts. A full round has passed for the king, who now wins or loses the crown. */
export function judgeKing(state: State) {
  const { king, turn, hands } = state;
  if (king !== turn) return;
  revealPoints(state, turn);
  const points = pointsOf(state, turn);
  const rivals = [...hands.keys()].filter(
    (seat) => seat !== turn && pointsOf(state, seat) >= points,
  );
  if (points >= state.target && rivals.length === 0) {
    state.winner = turn;
    return;
  }
  // Everyone may see what stopped the king.
  if (points >= state.target) for (const seat of rivals) reveal(state, seat);
  state.king = null;
  addToLog(state, { type: 'dethroned', seat: turn });
}
