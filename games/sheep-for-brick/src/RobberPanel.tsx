import { useState } from 'react';
import type { Hand } from './index.ts';
import { countCards, type Robbery } from './robber.ts';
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
    <section aria-label="Discard" className="sfb-offer">
      <h3>A 7! Discard half your cards</h3>
      <p>
        Chosen {count} of {owed}.
      </p>
      <Side
        label="Discard"
        cards={cards}
        limit={count < owed ? hand : cards}
        blocked={NOTHING}
        onChange={setCards}
      />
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
    <section aria-label="Steal from" className="sfb-offer">
      <h3>Steal a card from</h3>
      <div className="sfb-buttons">
        {victims.map((victim) => (
          <button key={victim} type="button" onClick={() => onChoose(victim)}>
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

export const describeRobbery = ({ thief, victim, resource }: Robbery, players: string[]) =>
  `${players[thief]} stole ${resource ? `1 ${resource}` : 'a card'} from ${players[victim]}.`;
