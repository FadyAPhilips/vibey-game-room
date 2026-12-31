import type { Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import { SPECTATOR } from '@vibey/engine';
import { colorOf, Icon } from './art.tsx';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES } from './map.ts';
import { NameTag } from './signs.tsx';
import {
  canPay,
  describeGood,
  GOODS,
  type Good,
  type Goods,
  isBankTrade,
  isFairTrade,
  type Reply,
  type SeenOffer,
  type Terms,
} from './trade.ts';

/** Nobody holds more of anything than this, even on the largest map. */
const MOST_CARDS = 29;

export const NOTHING: Hand = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
export const NO_TERMS: Terms = { give: NOTHING, get: NOTHING };
/** The same trade, seen from the other side. */
export const flip = ({ give, get }: Terms): Terms => ({ give: get, get: give });

export const ownedBy = ({ hand, tokens }: View, seat: number) => ({
  ...hand,
  token: tokens?.[seat] ?? 0,
});

export const listCards = (goods: Goods) =>
  GOODS.flatMap((good) => (goods[good] ? [describeGood(goods[good], good)] : [])).join(', ');

const MARKS = {
  accept: 'M2 5.300 4.200 7.500 8.200 2.700',
  decline: 'M2.500 2.500l5 5M7.500 2.500l-5 5',
  counter: 'M2 8l.5-2.200L6.700 1.600l1.700 1.700L4.200 7.500z',
  blocked: 'M5 1.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M2.600 2.600l4.800 4.800',
  waiting: 'M2.200 5h0M5 5h0M7.800 5h0',
  people:
    'M3.500 1.800a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3M.8 8.300c0-3.600 5.400-3.600 5.400 0M6.500 2a1.400 1.400 0 0 1 0 2.700M7.300 5.800c1.300.2 1.900 1.100 1.900 2.500',
  bank: 'M1.200 3.800 5 1.500l3.800 2.300zM2.300 4v3.500M5 4v3.500M7.700 4v3.500M1.200 8.300h7.600',
  arrow: 'M1.500 5h7M5.800 2.300 8.500 5 5.800 7.700',
  from: 'M8.500 5h-7M4.200 2.300 1.500 5l2.700 2.700',
  swap: 'M1.500 3.500h6.500M6 1.500l2 2-2 2M8.500 6.800H2M4 4.800l-2 2 2 2',
};

export function Mark({ name }: { name: keyof typeof MARKS }) {
  return (
    <svg className={`sfb-mark sfb-mark-${name}`} viewBox="0 0 10 10" aria-hidden="true">
      <path d={MARKS[name]} />
    </svg>
  );
}

/** One side of a choice of cards. Each press adds a card. */
export function Side({
  label,
  cards,
  limit,
  onChange,
}: {
  label: string;
  cards: Hand;
  limit: Hand;
  onChange: (cards: Hand) => void;
}) {
  return (
    <fieldset className="sfb-side">
      <legend>{label}</legend>
      {RESOURCES.map((resource) => (
        <button
          key={resource}
          type="button"
          className={cards[resource] > 0 ? 'sfb-picked' : undefined}
          aria-label={`${label}: add 1 ${resource}, now ${cards[resource]}`}
          disabled={cards[resource] >= limit[resource]}
          onClick={() => onChange({ ...cards, [resource]: cards[resource] + 1 })}
        >
          <Icon resource={resource} />
          <strong>{cards[resource]}</strong>
        </button>
      ))}
    </fieldset>
  );
}

/**
 * Puts a trade together, as seen by whoever is filling it in. Cards to give come from their hand,
 * below this. Without `onOffer` it suggests a change to someone else's offer.
 */
export function TradeRow({
  view,
  seat,
  terms,
  canAct,
  onChange,
  onOffer,
  onBank,
  onSuggest,
  onClose,
}: {
  view: View;
  seat: number;
  terms: Terms;
  canAct: boolean;
  onChange: (terms: Terms) => void;
  onOffer?: () => void;
  onBank?: () => void;
  onSuggest?: () => void;
  onClose: () => void;
}) {
  const { give, get } = terms;
  const canOffer = canAct && isFairTrade(terms) && canPay(ownedBy(view, seat), give);
  const given = GOODS.filter((good) => give[good]);
  const rate = given.length === 1 ? view.rates[given[0] as Good] : null;
  /** Everyone can work this out from what is left in the bank. */
  const isMissing = !canPay(view.others, get);
  const canSwap = canOffer && isBankTrade(terms, view.rates) && canPay(view.bank, get);
  /** Tokens can only be traded when the house rule is on. */
  const goods: readonly Good[] = view.rules?.catchUp ? GOODS : RESOURCES;

  const chips = (side: 'give' | 'get') =>
    GOODS.flatMap((good) => {
      const count = terms[side][good];
      if (!count) return [];
      return [
        <button
          key={good}
          type="button"
          className="sfb-chip"
          aria-label={`${side === 'give' ? 'Give' : 'Get'} ${count} ${good}: take 1 back`}
          onClick={() => onChange({ ...terms, [side]: { ...terms[side], [good]: count - 1 } })}
        >
          <Icon resource={good} />
          <strong>{count}</strong>
        </button>,
      ];
    });

  return (
    <section aria-label={onSuggest ? 'Suggest a change' : 'Trade'} className="sfb-trading">
      <div>
        <span className="sfb-side-name">Get</span>
        {goods.map((good) => (
          <button
            key={good}
            type="button"
            className="sfb-chip"
            aria-label={`Get 1 more ${good}`}
            disabled={Boolean(give[good]) || (get[good] ?? 0) >= MOST_CARDS}
            onClick={() => onChange({ give, get: { ...get, [good]: (get[good] ?? 0) + 1 } })}
          >
            <Icon resource={good} />
          </button>
        ))}
        <button type="button" className="sfb-shut" aria-label="Close trading" onClick={onClose}>
          <Mark name="decline" />
        </button>
      </div>
      <div>
        <span className="sfb-side-name">Give</span>
        {given.length > 0 ? chips('give') : <span className="sfb-empty">Tap your cards</span>}
        <Mark name="arrow" />
        {chips('get')}
        <span className="sfb-send">
          {onBank && (
            <button
              type="button"
              aria-label="Trade with the bank"
              title={rate ? `The bank takes ${rate} for 1` : 'Trade with the bank'}
              disabled={!canSwap}
              onClick={onBank}
            >
              <Mark name="bank" />
              {rate && `${rate}:1`}
            </button>
          )}
          {onOffer && (
            <button
              type="button"
              aria-label="Offer to players"
              title={
                isMissing ? 'The other players have too few of those cards' : 'Offer to players'
              }
              disabled={!canOffer || isMissing}
              onClick={onOffer}
            >
              <Mark name="people" />
              {isMissing ? 'Nobody has it' : 'Offer'}
            </button>
          )}
          {onSuggest && (
            <button type="button" disabled={!canOffer} onClick={onSuggest}>
              Suggest
            </button>
          )}
        </span>
      </div>
    </section>
  );
}

export function Cards({ goods }: { goods: Goods }) {
  return (
    <span className="sfb-goods">
      <span className="sfb-words">{listCards(goods)}</span>
      {GOODS.map((good) =>
        goods[good] ? (
          <span key={good} aria-hidden="true">
            <Icon resource={good} />
            <strong>{goods[good]}</strong>
          </span>
        ) : null,
      )}
    </span>
  );
}

const ANSWERS = {
  accept: 'accepted',
  decline: 'declined',
  counter: 'suggested a change',
  blocked: 'blocked',
  waiting: 'no answer yet',
};

/** Every open offer, with everyone's answers and whatever this player can do about it. */
export function Offers({
  view,
  seat,
  players,
  pictures,
  canAct,
  play,
  countering,
  onCounter,
}: {
  view: View;
  seat: number;
  players: string[];
  pictures: Picture[];
  canAct: boolean;
  play: (move: Move) => void;
  /** The offer this player is suggesting a change to. */
  countering: number | null;
  onCounter: (offer: SeenOffer) => void;
}) {
  if (view.offers.length === 0) return null;
  const isMine = seat === view.turn;
  const owned = ownedBy(view, seat);

  const face = (player: number) => (
    <Avatar
      picture={pictures[player] ?? 'sheep'}
      color={colorOf(player)}
      className="sfb-offer-face"
    />
  );

  return (
    <section aria-label="Trade offers" className="sfb-offers">
      {view.offers.map((offer) => {
        const mine = offer.replies[seat];
        const answer = (reply: Reply | null) => play({ type: 'reply', offer: offer.id, reply });
        /** Pressing the same answer again takes it back. */
        const toggle = (type: 'accept' | 'decline') =>
          answer(mine?.type === type ? null : { type });
        const deal = (player: number, { give, get }: Terms) =>
          play({ type: 'deal', offer: offer.id, seat: player, terms: { give, get } });
        const isNew = seat !== SPECTATOR && !isMine && !mine;
        return (
          <article
            key={offer.id}
            aria-label={`${isMine ? 'Your offer' : `Offer from ${players[view.turn]}`}: ${listCards(offer.give)} for ${listCards(offer.get)}`}
            className={isNew ? 'sfb-offer sfb-new' : 'sfb-offer'}
          >
            {!isMine && (
              <span className="sfb-offerer">
                <NameTag seat={view.turn}>{players[view.turn]}</NameTag>
              </span>
            )}
            <div className="sfb-terms">
              {!isMine && face(view.turn)}
              <Cards goods={offer.give} />
              <Mark name={isMine ? 'arrow' : 'swap'} />
              <Cards goods={offer.get} />
              {isMine && (
                <button
                  type="button"
                  className="sfb-shut"
                  aria-label="Withdraw offer"
                  disabled={!canAct}
                  onClick={() => play({ type: 'cancel', offer: offer.id })}
                >
                  <Mark name="decline" />
                </button>
              )}
            </div>
            {seat !== SPECTATOR && !isMine && (
              <div className="sfb-answers">
                <button
                  type="button"
                  aria-label="Accept"
                  title={mine?.type === 'accept' ? 'Take this answer back' : 'Accept'}
                  aria-pressed={mine?.type === 'accept'}
                  disabled={!canAct || !canPay(owned, offer.get)}
                  onClick={() => toggle('accept')}
                >
                  <Mark name="accept" />
                </button>
                <button
                  type="button"
                  aria-label="Decline"
                  title={mine?.type === 'decline' ? 'Take this answer back' : 'Decline'}
                  aria-pressed={mine?.type === 'decline'}
                  disabled={!canAct}
                  onClick={() => toggle('decline')}
                >
                  <Mark name="decline" />
                </button>
                <button
                  type="button"
                  aria-label={mine?.type === 'counter' ? 'Take back your change' : 'Change'}
                  title={mine?.type === 'counter' ? 'Take this answer back' : 'Suggest a change'}
                  aria-pressed={mine?.type === 'counter' || countering === offer.id}
                  disabled={!canAct}
                  onClick={() => (mine?.type === 'counter' ? answer(null) : onCounter(offer))}
                >
                  <Mark name="counter" />
                </button>
              </div>
            )}
            <ul>
              {offer.replies.map((reply, player) => {
                if (player === view.turn || (player === seat && reply?.type !== 'counter')) {
                  return null;
                }
                const type = reply?.type ?? 'waiting';
                const terms = reply?.type === 'counter' ? reply.terms : null;
                const content = (
                  <>
                    <span className="sfb-answered">
                      {face(player)}
                      <Mark name={type} />
                    </span>
                    {terms && (
                      <>
                        <Cards goods={terms.give} />
                        <Mark name={isMine ? 'arrow' : 'swap'} />
                        <Cards goods={terms.get} />
                      </>
                    )}
                  </>
                );
                const name = player === seat ? 'You' : players[player];
                const words = `${name}: ${ANSWERS[type]}`;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
                  <li key={player} className={terms ? 'sfb-counter' : undefined} title={words}>
                    {isMine && (type === 'accept' || terms) ? (
                      <button
                        type="button"
                        className="sfb-agree"
                        aria-label={
                          terms
                            ? `Trade with ${name}: ${listCards(terms.give)} for ${listCards(terms.get)}`
                            : `Trade with ${name}`
                        }
                        disabled={!canAct}
                        onClick={() => deal(player, terms ?? offer)}
                      >
                        {content}
                      </button>
                    ) : (
                      <>
                        <span className="sfb-words">{words}</span>
                        {content}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
