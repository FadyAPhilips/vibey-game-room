import { type CSSProperties, type ReactNode, useState } from 'react';
import { Icon } from './art.tsx';
import { DevelopmentFace } from './CardFace.tsx';
import { type Card, canPlayCard, plentyFrom } from './cards.ts';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES } from './map.ts';
import { countCards } from './robber.ts';
import { NOTHING, Side } from './TradePanel.tsx';

export const CARDS: Record<Card, { name: string; effect: string }> = {
  knight: { name: 'Knight', effect: 'Move the robber and steal a card.' },
  point: { name: 'Victory point', effect: 'Counts by itself. Only you can see it.' },
  roads: { name: 'Road building', effect: 'Place 2 roads for free.' },
  plenty: { name: 'Year of plenty', effect: 'Take any 2 resources from the bank.' },
  monopoly: { name: 'Monopoly', effect: 'Take all of one resource from everyone.' },
};

/** Cards of one kind in a player's hand, as a stack of at most three with their number. */
export function Kind({
  count,
  name,
  children,
}: {
  count: number;
  name: string;
  children: ReactNode;
}) {
  const behind = Math.min(Math.max(count, 1), 3) - 1;
  return (
    <span className="sfb-kind" style={{ '--behind': behind } as CSSProperties}>
      {[2, 1, 0].slice(2 - behind).map((back) => (
        <span key={back} className="sfb-card" style={{ '--back': back } as CSSProperties}>
          {children}
        </span>
      ))}
      <strong>{count}</strong>
      <span className="sfb-label">{name}</span>
    </span>
  );
}

/** Explains something when someone points at it, for those who have a mouse. */
export function Tip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="sfb-tipped">
      {children}
      <span role="tooltip" className="sfb-tip">
        {text}
      </span>
    </span>
  );
}

/** What a card does under the rules of this match. */
const effectOf = (card: Card, { rules }: View) =>
  card === 'knight' && rules?.merchant
    ? 'Move the robber and steal a card, or move the Merchant.'
    : CARDS[card].effect;

/** The player's own development cards. Choosing one opens its details. */
export function HeldCards({
  view,
  open,
  onOpen,
}: {
  view: View;
  open: Card | null;
  onOpen: (card: Card) => void;
}) {
  const kinds = (Object.keys(CARDS) as Card[]).flatMap((card) => {
    const count = view.held.filter((held) => held.card === card).length;
    return count > 0 ? [{ card, count }] : [];
  });
  return (
    <section aria-label="Your development cards" className="sfb-development">
      <h3>Development cards</h3>
      <div className="sfb-held">
        {kinds.length === 0 && <p>No development cards yet</p>}
        {kinds.map(({ card, count }) => (
          <Tip key={card} text={effectOf(card, view)}>
            <button
              type="button"
              aria-label={`${CARDS[card].name}: ${count}`}
              aria-pressed={open === card}
              onClick={() => onOpen(card)}
            >
              <Kind count={count} name={CARDS[card].name}>
                <DevelopmentFace card={card} />
              </Kind>
            </button>
          </Tip>
        ))}
      </div>
    </section>
  );
}

/** What a development card does, and the way to play it. */
export function CardDetails({
  card,
  view,
  seat,
  canAct,
  play,
  onClose,
}: {
  card: Card;
  view: View;
  seat: number;
  canAct: boolean;
  play: (move: Move) => void;
  onClose: () => void;
}) {
  const isReady = view.held.some((held) => held.card === card && !held.isNew);
  const isWaiting = card === 'knight' && view.isGentle;
  const canPlay = canAct && isReady && !isWaiting && canPlayCard(view, seat);
  function playCard(move: Move) {
    onClose();
    play(move);
  }
  return (
    <section aria-label={CARDS[card].name} className="sfb-panel">
      <h3>{CARDS[card].name}</h3>
      <p>{effectOf(card, view)}</p>
      {card !== 'point' && !canPlay && (
        <p>
          {isWaiting
            ? "Knights can't be played until everyone has had two turns."
            : whyNot(view, seat, isReady)}
        </p>
      )}
      {canPlay && card === 'plenty' && (
        <TakeForm
          bank={view.bank}
          count={plentyFrom(view.bank)}
          onSubmit={(take) => playCard({ type: 'play', card, take })}
        />
      )}
      {canPlay && card === 'monopoly' && (
        <div className="sfb-side">
          {RESOURCES.map((resource) => (
            <button
              key={resource}
              type="button"
              aria-label={`Take all ${resource}`}
              onClick={() => playCard({ type: 'play', card, resource })}
            >
              <Icon resource={resource} />
              <small>{resource}</small>
            </button>
          ))}
        </div>
      )}
      <div className="sfb-buttons">
        {canPlay && (card === 'knight' || card === 'roads') && (
          <button type="button" onClick={() => playCard({ type: 'play', card })}>
            Play
          </button>
        )}
        <button type="button" className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}

function whyNot({ turn, played }: View, seat: number, isReady: boolean) {
  if (!isReady) return 'You can play it from your next turn.';
  if (turn !== seat) return 'You can play it on your turn.';
  return played ? 'You already played a card this turn.' : "You can't play it right now.";
}

/** For choosing this many cards from the bank. */
export function TakeForm({
  bank,
  count,
  disabled = false,
  onSubmit,
}: {
  bank: Hand;
  count: number;
  disabled?: boolean;
  onSubmit: (take: Hand) => void;
}) {
  const [take, setTake] = useState(NOTHING);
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
        <button type="button" disabled={disabled || !isFull} onClick={() => onSubmit(take)}>
          Take these
        </button>
        <button type="button" className="quiet" onClick={() => setTake(NOTHING)}>
          Clear
        </button>
      </div>
    </>
  );
}
