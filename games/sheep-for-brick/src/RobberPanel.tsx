import { useState } from 'react';
import { colorOf, inkOf } from './art.tsx';
import type { Hand } from './index.ts';
import { countCards } from './robber.ts';
import { NOTHING, Side } from './TradePanel.tsx';

export function DiscardForm({
  hand,
  owed,
  disabled,
  onSubmit,
}: {
  hand: Hand;
  owed: number;
  disabled: boolean;
  onSubmit: (cards: Hand) => void;
}) {
  const [cards, setCards] = useState(NOTHING);
  const count = countCards(cards);
  return (
    <section aria-label="Discard" className="sfb-panel">
      <h3>A 7! Discard half your cards</h3>
      <p>
        Chosen {count} of {owed}.
      </p>
      <Side label="Discard" cards={cards} limit={count < owed ? hand : cards} onChange={setCards} />
      <div className="sfb-buttons">
        <button type="button" disabled={disabled || count !== owed} onClick={() => onSubmit(cards)}>
          Discard {owed} cards
        </button>
        <button type="button" className="quiet" onClick={() => setCards(NOTHING)}>
          Clear
        </button>
      </div>
    </section>
  );
}

export type KnightPiece = 'robber' | 'merchant' | 'rogue';
const PIECES: Record<KnightPiece, { name: string; effect: string }> = {
  robber: { name: 'The robber', effect: 'The robber blocks a hex, and you steal a card there.' },
  merchant: {
    name: 'The Merchant',
    effect:
      'The Merchant lets everyone beside its hex choose which resources they get when its number is rolled.',
  },
  rogue: {
    name: 'The Rogue',
    effect: 'The Rogue blocks a hex, and a random player there loses a card to the bank.',
  },
};

/** After a knight, when there is more than the robber to move. */
export function PieceChoice({
  pieces,
  onChoose,
}: {
  pieces: KnightPiece[];
  onChoose: (piece: KnightPiece) => void;
}) {
  return (
    <section aria-label="Your knight" className="sfb-panel">
      <h3>What does your knight move?</h3>
      {pieces.map((piece) => (
        <p key={piece}>{PIECES[piece].effect}</p>
      ))}
      <div className="sfb-buttons">
        {pieces.map((piece) => (
          <button key={piece} type="button" onClick={() => onChoose(piece)}>
            {PIECES[piece].name}
          </button>
        ))}
      </div>
    </section>
  );
}

export function VictimChoice({
  victims,
  players,
  onChoose,
  onBack,
}: {
  victims: number[];
  players: string[];
  onChoose: (victim: number) => void;
  onBack: () => void;
}) {
  return (
    <section aria-label="Steal from" className="sfb-panel">
      <h3>Steal a card from</h3>
      <div className="sfb-buttons">
        {victims.map((victim) => (
          <button
            key={victim}
            type="button"
            style={{ background: colorOf(victim), color: inkOf(victim) }}
            onClick={() => onChoose(victim)}
          >
            {players[victim]}
          </button>
        ))}
        <button type="button" className="quiet" onClick={onBack}>
          Choose another hex
        </button>
      </div>
    </section>
  );
}
