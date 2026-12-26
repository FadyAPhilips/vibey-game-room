import { useState } from 'react';
import { Icon } from './art.tsx';
import { type Card, canPlayCard, type PlayedCard, plentyFrom } from './cards.ts';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES } from './map.ts';
import { countCards } from './robber.ts';
import { listCards, NOTHING, Side } from './TradePanel.tsx';

const CARDS: Record<Card, { name: string; effect: string }> = {
  knight: { name: 'Knight', effect: 'Move the robber and steal a card.' },
  point: { name: 'Victory point', effect: 'Counts by itself. Only you can see it.' },
  roads: { name: 'Road building', effect: 'Place 2 roads for free.' },
  plenty: { name: 'Year of plenty', effect: 'Take any 2 resources from the bank.' },
  monopoly: { name: 'Monopoly', effect: 'Take all of one resource from everyone.' },
};

/** The player's own development cards, with buttons for those they can play now. */
export function CardPanel({
  view,
  seat,
  canAct,
  play,
}: {
  view: View;
  seat: number;
  canAct: boolean;
  play: (move: Move) => void;
}) {
  const [choosing, setChoosing] = useState<Card | null>(null);
  const canPlay = canAct && canPlayCard(view, seat);
  const kinds = (Object.keys(CARDS) as Card[]).flatMap((card) => {
    const mine = view.held.filter((held) => held.card === card);
    return mine.length > 0 ? [{ card, mine }] : [];
  });
  if (kinds.length === 0) return null;

  function start(card: Card) {
    if (card === 'knight' || card === 'roads') play({ type: 'play', card });
    else setChoosing(card);
  }
  if (canPlay && choosing) {
    return (
      <section aria-label={CARDS[choosing].name} className="sfb-offer">
        <h3>{CARDS[choosing].name}</h3>
        <p>{CARDS[choosing].effect}</p>
        {choosing === 'plenty' ? (
          <PlentyForm
            bank={view.bank}
            onSubmit={(take) => {
              setChoosing(null);
              play({ type: 'play', card: 'plenty', take });
            }}
          />
        ) : (
          <div className="sfb-offer-side">
            {RESOURCES.map((resource) => (
              <button
                key={resource}
                type="button"
                aria-label={`Take all ${resource}`}
                onClick={() => {
                  setChoosing(null);
                  play({ type: 'play', card: 'monopoly', resource });
                }}
              >
                <Icon resource={resource} />
                <span>{resource}</span>
              </button>
            ))}
          </div>
        )}
        <button type="button" className="quiet" onClick={() => setChoosing(null)}>
          Back
        </button>
      </section>
    );
  }
  return (
    <section aria-label="Your development cards">
      <h3>Your development cards</h3>
      <ul className="sfb-cards">
        {kinds.map(({ card, mine }) => {
          const isReady = mine.some(({ isNew }) => !isNew);
          return (
            <li key={card}>
              <span>
                <strong>
                  {CARDS[card].name}
                  {mine.length > 1 && ` ×${mine.length}`}
                </strong>
                <small>
                  {isReady || card === 'point'
                    ? CARDS[card].effect
                    : 'Playable from your next turn.'}
                </small>
              </span>
              {card !== 'point' && (
                <button
                  type="button"
                  aria-label={`Play ${CARDS[card].name}`}
                  disabled={!canPlay || !isReady}
                  onClick={() => start(card)}
                >
                  Play
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PlentyForm({ bank, onSubmit }: { bank: Hand; onSubmit: (take: Hand) => void }) {
  const [take, setTake] = useState(NOTHING);
  const count = plentyFrom(bank);
  const isFull = countCards(take) >= count;
  return (
    <>
      <Side
        label="Take"
        cards={take}
        limit={isFull ? take : bank}
        blocked={NOTHING}
        onChange={setTake}
      />
      <div className="sfb-buttons">
        <button type="button" disabled={!isFull} onClick={() => onSubmit(take)}>
          Take these
        </button>
        <button type="button" className="quiet" onClick={() => setTake(NOTHING)}>
          Clear
        </button>
      </div>
    </>
  );
}

export function describePlayed({ card, gained }: PlayedCard, name: string | undefined) {
  const result = gained ? ` and got ${listCards(gained) || 'nothing'}` : '';
  const played = card === 'knight' ? 'a knight' : CARDS[card].name.toLowerCase();
  return `${name} played ${played}${result}.`;
}
