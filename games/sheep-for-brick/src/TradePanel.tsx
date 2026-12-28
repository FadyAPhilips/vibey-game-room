import { SPECTATOR } from '@vibey/engine';
import { useState } from 'react';
import { Icon } from './art.tsx';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES, type Resource } from './map.ts';
import {
  canPay,
  describeGood,
  GOODS,
  type Good,
  type Goods,
  isFairTrade,
  type Reply,
  type Terms,
} from './trade.ts';

/** Nobody holds more of anything than this, even on the largest map. */
const MOST_CARDS = 29;

export const NOTHING: Hand = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
/** The same trade, seen from the other side. */
const flip = ({ give, get }: Terms): Terms => ({ give: get, get: give });

/** Tokens can only be traded when the house rule is on. */
const goodsIn = ({ rules }: View): readonly Good[] => (rules?.catchUp ? GOODS : RESOURCES);
const ownedBy = ({ hand, tokens }: View, seat: number): Goods => ({
  ...hand,
  token: tokens?.[seat] ?? 0,
});

export const listCards = (goods: Goods) =>
  GOODS.flatMap((good) => (goods[good] ? [describeGood(goods[good], good)] : [])).join(', ');

/** One side of a trade. Each press adds a card. */
export function Side({
  label,
  goods = RESOURCES,
  cards,
  limit,
  blocked,
  onChange,
}: {
  label: string;
  /** What can be picked. */
  goods?: readonly Good[];
  cards: Goods;
  limit?: Goods;
  blocked: Goods;
  onChange: (cards: Goods) => void;
}) {
  return (
    <fieldset className="sfb-side">
      <legend>{label}</legend>
      {goods.map((good) => {
        const count = cards[good] ?? 0;
        return (
          <button
            key={good}
            type="button"
            className={count > 0 ? 'sfb-picked' : undefined}
            aria-label={`${label}: add 1 ${good}, now ${count}`}
            disabled={Boolean(blocked[good]) || count >= (limit?.[good] ?? MOST_CARDS)}
            onClick={() => onChange({ ...cards, [good]: count + 1 })}
          >
            <Icon resource={good} />
            <strong>{count}</strong>
          </button>
        );
      })}
    </fieldset>
  );
}

/** Puts a trade together, from the point of view of whoever is filling it in. */
function TradeForm({
  goods,
  owned,
  start,
  submitLabel,
  disabled,
  onSubmit,
  onClose,
}: {
  goods: readonly Good[];
  owned: Goods;
  start?: Terms;
  submitLabel: string;
  disabled: boolean;
  onSubmit: (terms: Terms) => void;
  onClose: () => void;
}) {
  const [terms, setTerms] = useState<Terms>(start ?? { give: NOTHING, get: NOTHING });
  const { give, get } = terms;
  return (
    <>
      <Side
        label="You give"
        goods={goods}
        cards={give}
        limit={owned}
        blocked={get}
        onChange={(cards) => setTerms({ give: cards, get })}
      />
      <Side
        label="You get"
        goods={goods}
        cards={get}
        blocked={give}
        onChange={(cards) => setTerms({ give, get: cards })}
      />
      <div className="sfb-buttons">
        <button
          type="button"
          disabled={disabled || !isFairTrade(terms) || !canPay(owned, give)}
          onClick={() => onSubmit(terms)}
        >
          {submitLabel}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={() => setTerms({ give: NOTHING, get: NOTHING })}
        >
          Clear
        </button>
        <button type="button" className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  );
}

/** Trading with the other players or the bank, for the player whose turn it is. */
export function TradePanel({
  view,
  seat,
  canAct,
  offerLabel,
  play,
  onOffer,
  onClose,
}: {
  view: View;
  seat: number;
  canAct: boolean;
  offerLabel: string;
  play: (move: Move) => void;
  onOffer: (terms: Terms) => void;
  onClose: () => void;
}) {
  return (
    <section aria-label="Trade" className="sfb-panel">
      <h3>Trade with players</h3>
      <TradeForm
        goods={goodsIn(view)}
        owned={ownedBy(view, seat)}
        submitLabel={offerLabel}
        disabled={!canAct}
        onSubmit={onOffer}
        onClose={onClose}
      />
      <BankTrade view={view} seat={seat} canAct={canAct} play={play} />
    </section>
  );
}

function BankTrade({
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
  const { rates, bank } = view;
  const [give, setGive] = useState<Good>('wood');
  const [get, setGet] = useState<Resource>('brick');
  const isPossible =
    give !== get && (ownedBy(view, seat)[give] ?? 0) >= rates[give] && bank[get] > 0;
  return (
    <section aria-label="Trade with the bank" className="sfb-bank">
      <h3>Trade with the bank</h3>
      <label>
        Give
        <select value={give} onChange={(event) => setGive(event.target.value as Good)}>
          {goodsIn(view).map((good) => (
            <option key={good} value={good}>
              {describeGood(rates[good], good)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Get
        <select value={get} onChange={(event) => setGet(event.target.value as Resource)}>
          {RESOURCES.map((resource) => (
            <option key={resource} value={resource}>
              1 {resource}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!canAct || !isPossible}
        onClick={() => play({ type: 'trade', give, get })}
      >
        Swap
      </button>
    </section>
  );
}

/** The open offer, with whatever this player can do about it. */
export function OpenOffer({
  view,
  offer,
  seat,
  players,
  canAct,
  play,
}: {
  view: View;
  offer: NonNullable<View['offer']>;
  seat: number;
  players: string[];
  canAct: boolean;
  play: (move: Move) => void;
}) {
  const [isCountering, setIsCountering] = useState(false);
  const isMine = seat === view.turn;
  const { give, get } = isMine ? offer : flip(offer);
  const canReply = seat !== SPECTATOR && !isMine && !offer.replies[seat];
  const isAffordable = canPay(ownedBy(view, seat), give);
  const answer = (reply: Reply) => play({ type: 'reply', offer: offer.id, reply });

  if (canReply && isCountering) {
    return (
      <section aria-label="Trade offer" className="sfb-panel">
        <h3>Suggest a change</h3>
        <TradeForm
          goods={goodsIn(view)}
          owned={ownedBy(view, seat)}
          start={{ give, get }}
          submitLabel="Suggest this"
          disabled={!canAct}
          onSubmit={(suggested) => answer({ type: 'counter', terms: flip(suggested) })}
          onClose={() => setIsCountering(false)}
        />
      </section>
    );
  }
  return (
    <section aria-label="Trade offer" className="sfb-panel">
      <h3>{isMine ? 'Your offer' : `${players[view.turn]} offers a trade`}</h3>
      <p>
        You give <strong>{listCards(give)}</strong> and get <strong>{listCards(get)}</strong>.
      </p>
      {canReply && (
        <>
          {!isAffordable && <p>You don't have all of that, but you can suggest a change.</p>}
          <div className="sfb-buttons">
            <button
              type="button"
              disabled={!canAct || !isAffordable}
              onClick={() => answer({ type: 'accept' })}
            >
              Accept
            </button>
            <button type="button" disabled={!canAct} onClick={() => answer({ type: 'decline' })}>
              Decline
            </button>
            <button type="button" className="quiet" onClick={() => setIsCountering(true)}>
              Suggest a change
            </button>
          </div>
        </>
      )}
      <ul className="sfb-replies">
        {offer.replies.map((reply, player) => {
          if (player === view.turn || (player === seat && !reply)) return null;
          const name = player === seat ? 'You' : players[player];
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
            <li key={player}>
              <span>{describeReply(name ?? '', reply, isMine)}</span>
              {isMine && reply && reply.type !== 'decline' && (
                <button
                  type="button"
                  disabled={!canAct}
                  onClick={() => play({ type: 'deal', offer: offer.id, seat: player })}
                >
                  Trade with {name}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {isMine && (
        <button
          type="button"
          className="quiet"
          disabled={!canAct}
          onClick={() => play({ type: 'cancel', offer: offer.id })}
        >
          Withdraw offer
        </button>
      )}
    </section>
  );
}

function describeReply(name: string, reply: Reply | null, isMine: boolean) {
  if (!reply) return `${name}: no answer yet`;
  if (reply.type === 'accept') return `${name} accepted`;
  if (reply.type === 'decline') return `${name} declined`;
  const { give, get } = reply.terms;
  return isMine
    ? `${name} suggests: you give ${listCards(give)} and get ${listCards(get)}`
    : `${name} suggested ${listCards(get)} for ${listCards(give)}`;
}
