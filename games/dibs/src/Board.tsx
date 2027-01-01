import { type BoardProps, SPECTATOR } from '@vibey/engine';
import { type ReactNode, useState } from 'react';
import { type Aim, aimFor, type Button, type Draft, extraCards, moveAim, newDraft } from './aim.ts';
import { CardBack, CardFace, colorsOf, DistrictIcon } from './art.tsx';
import './board.css';
import { ABOUT, cardOf, districtsOf, isAction, nameOf, totalOf, worthOf } from './cards.ts';
import { Flights } from './Flights.tsx';
import { answererOf, type Effect, type Move, type Pile, PLAYS, type View } from './index.ts';
import { countOf, describe } from './log.ts';
import { payableFrom, suggestPayment } from './payment.ts';
import { buildingsOn, rentOf } from './piles.ts';
import { type Looking, MySide, Opponent } from './Sides.tsx';
import { useSounds } from './sounds.ts';

const NEWS_SHOWN = 3;

/** Places first, then what to do with the rest, and money last. */
const ORDER = ['joker', 'wild', 'place', 'rent', 'action', 'money'];
const orderOf = (card: number) => {
  const { type } = cardOf(card);
  // Copies of a card stay together, also those of the second deck.
  return [ORDER.indexOf(type), type === 'money' ? worthOf(card) : 0] as const;
};
const sorted = (hand: number[]) =>
  [...hand].sort((a, b) => {
    const [[kindA, valueA], [kindB, valueB]] = [orderOf(a), orderOf(b)];
    return kindA - kindB || valueA - valueB || nameOf(a).localeCompare(nameOf(b));
  });

const toggled = (cards: number[], card: number) =>
  cards.includes(card) ? cards.filter((one) => one !== card) : [...cards, card];

/** What the middle of the table says. */
interface Panel {
  title: string;
  hint?: ReactNode;
  buttons?: (Button & { isMain?: boolean; isDisabled?: boolean })[];
}

export function Board({
  view,
  seat,
  players,
  pictures,
  status,
  canAct,
  play,
  playSound,
  showLog,
}: BoardProps<View, Move>) {
  useSounds(view.news, seat, playSound);
  /** The card in hand, or wild on the table, that is being used. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [looking, setLooking] = useState<Looking | null>(null);
  /** What they chose to pay with instead of the suggestion, and for which question. */
  const [paying, setPaying] = useState<{ key: string; cards: number[] } | null>(null);
  const [discards, setDiscards] = useState<number[] | null>(null);

  const { pending, hand } = view;
  const isWatching = seat === SPECTATOR;
  const isOver = view.won !== null || view.tally !== null;
  const isMyTurn = canAct && !pending && view.turn === seat;
  const canPlay = isMyTurn && view.playsLeft > 0;
  const mine = view.piles[seat] ?? [];
  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  const nameIn = (player: number) => players[player] ?? 'Someone';

  /** What this player has to answer now. Whoever played the card answers one No way at a time. */
  const open = canAct ? pending?.open.find((one) => answererOf(pending, one) === seat) : undefined;
  const isCharged = open?.seat === seat && pending?.effect.type === 'charge';
  const amount = pending?.effect.type === 'charge' ? pending.effect.amount : 0;
  const question = `${pending?.id}-${open?.noWays}`;
  const payable = isCharged ? payableFrom(view.banks[seat] ?? [], mine) : [];
  const paid =
    paying?.key === question && paying.cards.every((card) => payable.includes(card))
      ? paying.cards
      : isCharged
        ? suggestPayment(view.banks[seat] ?? [], mine, amount)
        : [];

  const extra = extraCards(hand);
  const discarding = isMyTurn && extra > 0 ? discards?.filter((card) => hand.includes(card)) : null;
  const isPlaced = (card: number) => mine.some(({ cards }) => cards.includes(card));
  // It may have been played, paid or taken since.
  const isDraftable =
    draft !== null &&
    !open &&
    !discarding &&
    !isOver &&
    (hand.includes(draft.card) || (isMyTurn && isPlaced(draft.card)));
  const chosen = isDraftable ? draft : null;

  function reset() {
    setDraft(null);
    setLooking(null);
    setDiscards(null);
  }
  function send(move: Move) {
    reset();
    play(move);
  }
  const table = { view, seat, players, canPlay, send, change: setDraft };
  const aim: Aim | null = chosen
    ? isPlaced(chosen.card)
      ? moveAim(chosen.card, table)
      : aimFor(chosen, table)
    : null;

  const lookedAt = looking && view.piles[looking.seat]?.find(({ id }) => id === looking.pile);

  function panel(): Panel {
    if (isOver) return { title: status };
    if (pending && open) return answerPanel(pending.by);
    if (discarding) {
      const isEnough = discarding.length === extra;
      return {
        title: `Choose ${countOf(extra, 'card')} to give up`,
        hint: 'You can keep 7. The others go under the draw pile.',
        buttons: [
          {
            label: isEnough ? 'Give up and end turn' : `${discarding.length} of ${extra} chosen`,
            isMain: true,
            isDisabled: !isEnough,
            onClick: () => send({ type: 'end', discards: discarding }),
          },
          { label: 'Back', onClick: reset },
        ],
      };
    }
    if (aim) return aim;
    if (pending) {
      const waiting = [...new Set(pending.open.map((one) => answererOf(pending, one)))];
      return { title: `Waiting for ${waiting.map(nameIn).join(', ')}` };
    }
    if (!isMyTurn) return { title: status };
    return {
      title: status,
      hint:
        view.playsLeft > 0
          ? 'Choose a card to play, or end your turn.'
          : 'You have played 3 cards. Move your wilds, or end your turn.',
    };
  }

  function answerPanel(by: number): Panel {
    if (!pending || !open) return { title: status };
    const noWay = hand.some((card) => isAction(card, 'noWay'));
    const target = open.seat === seat ? null : open.seat;
    const refuse = { label: 'Play No way', onClick: () => send({ type: 'noWay', target }) };
    const refusing = noWay ? [refuse] : [];
    if (target !== null) {
      return {
        title: `${nameIn(target)} said No way`,
        hint: noWay ? 'Let it go, or answer with a No way of your own.' : 'Your card does nothing.',
        buttons: [
          { label: 'Let it go', isMain: true, onClick: () => send({ type: 'accept', target }) },
          ...refusing,
        ],
      };
    }
    const again = open.noWays > 0 ? `${nameIn(by)} answered your No way with another one. ` : '';
    if (!isCharged) {
      return {
        title: wishOf(pending.effect, nameIn(by), mine),
        hint: again || undefined,
        buttons: [
          { label: 'Accept', isMain: true, onClick: () => send({ type: 'accept', target }) },
          ...refusing,
        ],
      };
    }
    const total = totalOf(paid);
    const isAll = paid.length === payable.length;
    return {
      title: wishOf(pending.effect, nameIn(by), mine),
      hint: (
        <>
          {again}
          {isAll && total < amount
            ? 'That is everything you have.'
            : 'Click cards on your side to change what you pay with.'}
          <meter min={0} max={amount} value={Math.min(total, amount)}>
            {total} of {amount}
          </meter>
        </>
      ),
      buttons: [
        {
          label: `Pay ${total}`,
          isMain: true,
          isDisabled: total < amount && !isAll,
          onClick: () => send({ type: 'pay', cards: paid }),
        },
        ...refusing,
      ],
    };
  }

  /** Clicking a card on this player's own side, when no card in hand is being used. */
  function onCard(card: number, pile: Pile | null) {
    if (isCharged) {
      if (!payable.includes(card)) return;
      return () => setPaying({ key: question, cards: toggled(paid, card) });
    }
    const isWild = pile && isMyTurn && districtsOf(card).length > 1;
    if (!isWild || buildingsOn(pile).length > 0 || discarding) return;
    return () => setDraft(draft?.card === card ? null : newDraft(card));
  }

  function onHand(card: number) {
    if (discarding) setDiscards(toggled(discarding, card));
    else setDraft(chosen?.card === card ? null : newDraft(card));
    setLooking(null);
  }

  const { title, hint, buttons = [] } = panel();
  const isBusy = buttons.length > 0 || Boolean(lookedAt);
  const count = players.length;
  // In turn order, starting with whoever comes after this player.
  const others = Array.from({ length: isWatching ? count : count - 1 }, (_, i) =>
    isWatching ? i : (seat + 1 + i) % count,
  );
  const noteFor = (player: number) => {
    if (view.left.includes(player)) return 'Left';
    const isAnswering = pending?.open.some((one) => answererOf(pending, one) === player);
    return isAnswering ? 'Deciding…' : '';
  };
  const latest = view.news.slice(-NEWS_SHOWN);

  return (
    <div className={isWatching ? 'dibs dibs-watching' : 'dibs'}>
      <div className={others.length > 5 ? 'dibs-others dibs-many' : 'dibs-others'}>
        {others.map((player) => (
          <Opponent
            key={player}
            view={view}
            player={player}
            name={nameIn(player)}
            picture={pictures[player]}
            aim={aim}
            note={noteFor(player)}
            onLook={setLooking}
          />
        ))}
      </div>

      <section aria-label="Table" className={isBusy ? 'dibs-table dibs-busy' : 'dibs-table'}>
        <span className="dibs-stack" data-spot="draw">
          <CardBack />
          <small>{view.drawLeft} left</small>
        </span>
        <div className={open ? 'dibs-panel dibs-asked' : 'dibs-panel'}>
          <h2 role="status">{title}</h2>
          {lookedAt && looking ? (
            <Look
              pile={lookedAt}
              owner={nameIn(looking.seat)}
              aim={aim}
              seat={looking.seat}
              onClose={() => setLooking(null)}
            />
          ) : (
            <>
              {hint && <div className="dibs-hint">{hint}</div>}
              {buttons.length > 0 && (
                <div className="dibs-buttons">
                  {buttons.map(({ label, district, isMain, isPressed, isDisabled, onClick }) => (
                    <button
                      key={label}
                      type="button"
                      className={`dibs-option ${district ? 'dibs-colored' : isMain ? '' : 'dibs-plain'}`}
                      style={district && colorsOf(district)}
                      aria-pressed={isPressed}
                      disabled={isDisabled}
                      onClick={onClick}
                    >
                      {district && <DistrictIcon district={district} />}
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {/* Still read aloud when the log or something else takes its place. */}
          <ul
            aria-label="Latest moves"
            aria-live="polite"
            className={showLog || isBusy ? 'dibs-words' : 'dibs-news'}
          >
            {latest.map((news) => (
              <li key={news.id}>{describe(news, nameFor)}</li>
            ))}
          </ul>
        </div>
        <span className="dibs-stack" data-spot="played">
          {view.played === null ? (
            <span className="dibs-empty">Play pile</span>
          ) : (
            <>
              <span className="dibs-words">Last played: {nameOf(view.played)}</span>
              <CardFace card={view.played} />
            </>
          )}
          <small>Played</small>
        </span>
      </section>

      {!isWatching && (
        <>
          <MySide
            view={view}
            seat={seat}
            aim={aim}
            chosen={isCharged ? paid : chosen ? [chosen.card, chosen.give ?? -1] : []}
            onCard={onCard}
          />
          <section
            aria-label="Your cards"
            className={isMyTurn ? 'dibs-hand dibs-turn' : 'dibs-hand'}
            data-spot={`hand-${seat}`}
          >
            <ul>
              {sorted(hand).map((card) => {
                const isPicked = discarding ? discarding.includes(card) : chosen?.card === card;
                return (
                  <li key={card}>
                    <button
                      type="button"
                      aria-label={nameOf(card)}
                      aria-pressed={isPicked}
                      className={
                        isPicked ? 'dibs-slot dibs-raised dibs-picked' : 'dibs-slot dibs-raised'
                      }
                      disabled={isOver || open !== undefined}
                      onClick={() => onHand(card)}
                    >
                      <CardFace card={card} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {!isOver && view.turn === seat && (
              <div className="dibs-end">
                <span className="dibs-plays" aria-hidden="true">
                  {Array.from({ length: PLAYS }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
                    <i key={i} className={i < view.playsLeft ? 'dibs-on' : undefined} />
                  ))}
                </span>
                <span>{countOf(view.playsLeft, 'play')} left</span>
                <button
                  type="button"
                  className={view.playsLeft > 0 ? 'dibs-finish dibs-plain' : 'dibs-finish'}
                  disabled={!isMyTurn || Boolean(discarding)}
                  onClick={() => {
                    if (extra === 0) send({ type: 'end', discards: [] });
                    else {
                      reset();
                      setDiscards([]);
                    }
                  }}
                >
                  End turn
                </button>
              </div>
            )}
          </section>
        </>
      )}
      <Flights news={view.news} />
    </div>
  );
}

function wishOf(effect: Effect, who: string, mine: Pile[]) {
  switch (effect.type) {
    case 'charge': {
      if (effect.why === 'party') return `${who} throws a party: pay ${effect.amount}`;
      const place = effect.district ? ` for ${ABOUT[effect.district].name}` : '';
      return `${who} wants ${effect.amount}${place}`;
    }
    case 'swipe':
      return `${who} wants your ${nameOf(effect.take)}`;
    case 'swap':
      return `${who} wants your ${nameOf(effect.take)} for ${nameOf(effect.give)}`;
    case 'takeover': {
      const pile = mine.find(({ id }) => id === effect.pile);
      return `${who} wants all of your ${pile ? ABOUT[pile.district].name : 'set'}`;
    }
  }
}

/** The cards in someone's pile, to see them or to choose one. */
function Look({
  pile,
  owner,
  seat,
  aim,
  onClose,
}: {
  pile: Pile;
  owner: string;
  seat: number;
  aim: Aim | null;
  onClose: () => void;
}) {
  return (
    <section aria-label="Pile" className="dibs-look">
      <p>
        {ABOUT[pile.district].name} of {owner}, rent {rentOf(pile)}
        <button type="button" className="dibs-plain" onClick={onClose}>
          Close
        </button>
      </p>
      <ul>
        {[...pile.cards, ...buildingsOn(pile)].map((card) => {
          const act = aim?.place?.(seat, pile, card);
          return (
            <li key={card}>
              <button
                type="button"
                aria-label={act ? `Take ${nameOf(card)}` : nameOf(card)}
                className={act ? 'dibs-slot dibs-aim' : 'dibs-slot'}
                disabled={!act}
                onClick={act}
              >
                <CardFace card={card} count={pile.cards.length} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
