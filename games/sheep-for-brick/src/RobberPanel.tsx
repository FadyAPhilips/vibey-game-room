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

/** After a knight, when there is a Merchant to move instead. */
export function PieceChoice({ onChoose }: { onChoose: (piece: 'robber' | 'merchant') => void }) {
  return (
    <section aria-label="Your knight" className="sfb-panel">
      <h3>What does your knight move?</h3>
      <p>The robber blocks a hex, and you steal a card there.</p>
      <p>
        The Merchant lets everyone beside its hex choose which resources they get when its number is
        rolled.
      </p>
      <div className="sfb-buttons">
        <button type="button" onClick={() => onChoose('robber')}>
          The robber
        </button>
        <button type="button" onClick={() => onChoose('merchant')}>
          The Merchant
        </button>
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
