import { type CSSProperties, type ReactNode, useState } from 'react';
import { Icon } from './art.tsx';
import { DevelopmentFace } from './CardFace.tsx';
import { type Aim, CustomChoice, hasTarget } from './CustomCards.tsx';
import { CARDS } from './cardNames.ts';
import { type Card, canPlayCard, isPassive, isSimple, plentyFrom } from './cards.ts';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES } from './map.ts';
import { countCards } from './robber.ts';
import { NOTHING, Side } from './TradePanel.tsx';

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
      <span className="sfb-label">
        {/* Long words would stick out of the card. */}
        {/\w{10}/.test(name) ? <small>{name}</small> : name}
      </span>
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
function effectOf(card: Card, { rules }: View) {
  const others = [rules?.merchant && 'the Merchant', rules?.rogue && 'the Rogue'].filter(Boolean);
  return card === 'knight' && others.length > 0
    ? `Move the robber and steal a card, or move ${others.join(' or ')}.`
    : CARDS[card].effect;
}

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
  players,
  canAct,
  play,
  onAim,
  onClose,
}: {
  card: Card;
  view: View;
  seat: number;
  players: string[];
  canAct: boolean;
  play: (move: Move) => void;
  /** For cards that are used on the island. */
  onAim: (aim: Aim) => void;
  onClose: () => void;
}) {
  const isReady = view.held.some((held) => held.card === card && !held.isNew);
  const isWaiting = card === 'knight' && view.isGentle;
  // One of these replaces the roll, and the other needs one first.
  const isTooSoon = card === 'personal' && view.phase.name === 'rolling';
  const isTooLate = card === 'loaded' && view.phase.name === 'building';
  const isAllowed = canAct && isReady && !isWaiting && canPlayCard(view, seat);
  const isUseful = hasTarget(card, view.cardTargets);
  const canPlay = isAllowed && !isTooSoon && !isTooLate && isUseful && !isPassive(card);
  function playCard(move: Move) {
    onClose();
    play(move);
  }
  return (
    <section aria-label={CARDS[card].name} className="sfb-panel">
      <h3>{CARDS[card].name}</h3>
      <p>{effectOf(card, view)}</p>
      {!isPassive(card) && !canPlay && (
        <p>
          {isWaiting
            ? "Knights can't be played until everyone has had two turns."
            : !isAllowed
              ? whyNot(view, seat, isReady)
              : isTooSoon
                ? 'Roll the dice for your turn first.'
                : isTooLate
                  ? 'You can only play it before you roll.'
                  : 'There is nothing to use it on right now.'}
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
      {canPlay && (
        <CustomChoice
          card={card}
          view={view}
          players={players}
          onPlay={playCard}
          onAim={(aim) => {
            onClose();
            onAim(aim);
          }}
        />
      )}
      <div className="sfb-buttons">
        {canPlay && isSimple(card) && (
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
      <Side label="Take" cards={take} limit={isFull ? take : bank} onChange={setTake} />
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
