import type { Move, Phase } from './index.ts';

const NUMBERS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
export const ordinal = (index: number) => NUMBERS[index] ?? `number ${index + 1}`;

/**
 * Asks whether to keep the map, in place of the usual actions, so that it covers nothing of the map.
 * Everyone sees how the vote is going.
 */
export function VotePanel({
  phase,
  seat,
  order,
  canAct,
  play,
}: {
  phase: Phase & { name: 'voting' };
  seat: number;
  order: number[];
  canAct: boolean;
  play: (move: Move) => void;
}) {
  const mine = phase.votes[seat];
  const count = (choice: boolean) => phase.votes.filter((vote) => vote === choice).length;
  const needed = Math.floor(phase.votes.length / 2) + 1;
  return (
    <section aria-label="Vote on the map" className="sfb-vote">
      <strong>{phase.round === 1 ? 'Play on this map?' : 'And this one?'}</strong>
      <p>
        You would go {ordinal(order.indexOf(seat))}. A new map needs {needed} votes, and shuffles
        the player order too.
      </p>
      <div className="sfb-buttons">
        {[false, true].map((again) => (
          <button
            key={String(again)}
            type="button"
            aria-pressed={mine === again}
            disabled={!canAct || mine !== null}
            onClick={() => play({ type: 'vote', again })}
          >
            {again ? 'New map' : 'Keep it'} ({count(again)})
          </button>
        ))}
      </div>
    </section>
  );
}
