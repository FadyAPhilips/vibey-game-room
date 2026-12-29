import type { ReactNode } from 'react';
import { colorOf, Icon, inkOf } from './art.tsx';
import { CARDS } from './cardNames.ts';
import type { CardPlay } from './cards.ts';
import type { Move, View } from './index.ts';
import { RESOURCES } from './map.ts';
import type { CardTargets } from './plays.ts';
import { listCards } from './TradePanel.tsx';

/** A card that is used on the island. The player picks a place, or two for the Surveyor. */
export type Aim =
  | { card: 'demolish'; piece: 'road' | 'city' }
  | { card: 'festival' }
  | { card: 'surveyor'; first: number | null };

/** Where it can be used, and how to say what a click there does. */
export function spotsToAim(aim: Aim, { cardTargets, hexes }: View) {
  const none: number[] = [];
  switch (aim.card) {
    case 'demolish':
      return aim.piece === 'road'
        ? { piece: 'road' as const, places: cardTargets?.roads ?? none, verb: 'Demolish road' }
        : { piece: 'city' as const, places: cardTargets?.cities ?? none, verb: 'Demolish city' };
    case 'festival':
      return { piece: 'hex' as const, places: cardTargets?.festival ?? none, verb: 'Celebrate on' };
    case 'surveyor': {
      const { first } = aim;
      const places = (cardTargets?.surveyor ?? none).filter(
        (hex) => first === null || hex === first || hexes[hex]?.token !== hexes[first]?.token,
      );
      return { piece: 'hex' as const, places, verb: 'Swap the number of', first };
    }
  }
}

export function hintToAim(aim: Aim) {
  switch (aim.card) {
    case 'demolish':
      return aim.piece === 'road'
        ? 'Choose a road to remove.'
        : 'Choose a city to turn back into a settlement.';
    case 'festival':
      return 'Choose a hex to pay everyone beside it.';
    case 'surveyor':
      return aim.first === null
        ? 'Choose the first hex.'
        : 'Choose the hex to swap its number with.';
  }
}

const ROLLS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];

/** Whether there is anything to use one of our own cards on. */
export function hasTarget(card: string, targets: CardTargets | null) {
  if (!targets) return false;
  if (card === 'demolish') return targets.roads.length + targets.cities.length > 0;
  return !(card in targets) || targets[card as keyof CardTargets].length > 0;
}

/** What to choose before one of our own cards can be played. */
export function CustomChoice({
  card,
  view,
  players,
  onPlay,
  onAim,
}: {
  card: CardPlay['card'];
  view: View;
  players: string[];
  onPlay: (move: CardPlay) => void;
  onAim: (aim: Aim) => void;
}) {
  const { cardTargets: targets } = view;
  switch (card) {
    case 'loaded':
      return (
        <div className="sfb-buttons">
          {ROLLS.map((total) => (
            <button
              key={total}
              type="button"
              aria-label={`Roll ${total}`}
              onClick={() => onPlay({ type: 'play', card, total })}
            >
              {total}
            </button>
          ))}
        </div>
      );
    case 'thief':
    case 'spy':
    case 'masquerade':
      return (
        <div className="sfb-buttons">
          {targets?.[card].map((victim) => (
            <button
              key={victim}
              type="button"
              style={{ background: colorOf(victim), color: inkOf(victim) }}
              onClick={() => onPlay({ type: 'play', card, victim })}
            >
              {players[victim]}
            </button>
          ))}
        </div>
      );
    case 'demolish':
      return (
        <div className="sfb-buttons">
          {(['road', 'city'] as const).map((piece) => (
            <button
              key={piece}
              type="button"
              disabled={targets?.[piece === 'road' ? 'roads' : 'cities'].length === 0}
              onClick={() => onAim({ card, piece })}
            >
              Choose a {piece}
            </button>
          ))}
        </div>
      );
    case 'festival':
    case 'surveyor':
      return (
        <div className="sfb-buttons">
          <button
            type="button"
            onClick={() => onAim(card === 'festival' ? { card } : { card, first: null })}
          >
            Choose on the map
          </button>
        </div>
      );
    default:
      return null;
  }
}

/** What someone wants to use their card on. Null for cards that affect only themselves. */
function describeUse(
  move: CardPlay,
  { hexes, roads, buildings }: View,
  nameOf: (seat: number) => string,
): string | null {
  const target = (seat: number | null | undefined) => {
    const name = nameOf(seat ?? 0);
    return name === 'You' ? 'you' : name;
  };
  const hexName = (hex: number) => `${hexes[hex]?.terrain} ${hexes[hex]?.token ?? ''}`.trim();
  switch (move.card) {
    case 'monopoly':
      return `Takes all ${move.resource}.`;
    case 'plenty':
      return `Takes ${listCards(move.take)}.`;
    case 'thief':
    case 'spy':
    case 'masquerade':
      return `Used on ${target(move.victim)}.`;
    case 'demolish': {
      const owner = move.piece === 'road' ? roads[move.place] : buildings[move.place]?.seat;
      return `Used on a ${move.piece} of ${target(owner)}.`;
    }
    case 'loaded':
      return `Rolls ${move.total}.`;
    case 'festival':
      return `Used on ${hexName(move.hex)}.`;
    case 'surveyor':
      return `Swaps ${move.hexes.map(hexName).join(' and ')}.`;
    default:
      return null;
  }
}

/** For the others, while a card waits to see whether anyone denies it. */
export function DenyPanel({
  view,
  seat,
  canAct,
  play,
  nameOf,
}: {
  view: View;
  seat: number;
  canAct: boolean;
  play: (move: Move) => void;
  nameOf: (seat: number) => string;
}): ReactNode {
  const { phase, turn, held } = view;
  if (phase.name !== 'denying' || seat === turn || phase.passed.includes(seat)) return null;
  const { name, effect } = CARDS[phase.move.card];
  return (
    <section aria-label="Card played" className="sfb-panel">
      <h3>
        {nameOf(turn)} plays {name}
      </h3>
      <p>
        {effect} {describeUse(phase.move, view, nameOf)}
      </p>
      <div className="sfb-buttons">
        {held.some(({ card }) => card === 'deny') && (
          <button type="button" disabled={!canAct} onClick={() => play({ type: 'deny' })}>
            Deny it
          </button>
        )}
        <button
          type="button"
          className="quiet"
          disabled={!canAct}
          onClick={() => play({ type: 'allow' })}
        >
          Let it happen
        </button>
      </div>
    </section>
  );
}

/** The cards a spy found, to take one of. */
export function SpyPanel({
  view,
  name,
  canAct,
  play,
}: {
  view: View;
  name: string;
  canAct: boolean;
  play: (move: Move) => void;
}) {
  const { spied } = view;
  if (!spied) return null;
  return (
    <section aria-label="Spy" className="sfb-panel">
      <h3>{name}'s cards</h3>
      <p>Choose one to take.</p>
      <div className="sfb-side">
        {RESOURCES.map((resource) => (
          <button
            key={resource}
            type="button"
            aria-label={`Take 1 ${resource} of ${spied[resource]}`}
            disabled={!canAct || spied[resource] === 0}
            onClick={() => play({ type: 'take', resource })}
          >
            <Icon resource={resource} />
            <strong>{spied[resource]}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
