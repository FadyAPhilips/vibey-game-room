import { useState } from 'react';
import { Icon } from './art.tsx';
import type { Hand, Move, View } from './index.ts';
import { RESOURCES, type Resource } from './map.ts';
import { TOKENS_PER_SWAP } from './options.ts';
import { canPay, isFairTrade, type Reply, type Terms } from './trade.ts';

export const NOTHING: Hand = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
/** The same trade, seen from the other side. */
const flip = ({ give, get }: Terms): Terms => ({ give: get, get: give });

export const listCards = (hand: Hand) =>
  RESOURCES.flatMap((resource) => (hand[resource] ? [`${hand[resource]} ${resource}`] : [])).join(
    ', ',
  );

/** One side of a trade. Each press adds a card. */
export function Side({
  label,
  cards,
  limit,
  blocked,
  onChange,
}: {
  label: string;
  cards: Hand;
  limit?: Hand;
  blocked: Hand;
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
          disabled={blocked[resource] > 0 || cards[resource] >= (limit?.[resource] ?? 19)}
          onClick={() => onChange({ ...cards, [resource]: cards[resource] + 1 })}
        >
          <Icon resource={resource} />
          <strong>{cards[resource]}</strong>
        </button>
      ))}
    </fieldset>
  );
}

/** Puts a trade together, from the point of view of whoever is filling it in. */
function TradeForm({
  hand,
  start,
  submitLabel,
  disabled,
  onSubmit,
  onClose,
}: {
  hand: Hand;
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
        cards={give}
        limit={hand}
        blocked={get}
        onChange={(cards) => setTerms({ give: cards, get })}
      />
      <Side
        label="You get"
        cards={get}
        blocked={give}
        onChange={(cards) => setTerms({ give, get: cards })}
      />
      <div className="sfb-buttons">
        <button
          type="button"
          disabled={disabled || !isFairTrade(terms) || !canPay(hand, give)}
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
        hand={view.hand}
        submitLabel={offerLabel}
        disabled={!canAct}
        onSubmit={onOffer}
        onClose={onClose}
      />
      <BankTrade view={view} canAct={canAct} play={play} />
      {view.rules?.catchUp && (
        <TokenSwap view={view} tokens={view.tokens?.[seat] ?? 0} canAct={canAct} play={play} />
      )}
    </section>
  );
}

function TokenSwap({
  view: { bank },
  tokens,
  canAct,
  play,
}: {
  view: View;
  tokens: number;
  canAct: boolean;
  play: (move: Move) => void;
}) {
  return (
    <section aria-label="Catch-up tokens" className="sfb-tokens">
      <h3>Catch-up tokens: {tokens}</h3>
      <p>Swap {TOKENS_PER_SWAP} for any resource.</p>
      <div className="sfb-side">
        {RESOURCES.map((resource) => (
          <button
            key={resource}
            type="button"
            aria-label={`Swap tokens for 1 ${resource}`}
            disabled={!canAct || tokens < TOKENS_PER_SWAP || bank[resource] === 0}
            onClick={() => play({ type: 'tokens', get: resource })}
          >
            <Icon resource={resource} />
          </button>
        ))}
      </div>
    </section>
  );
}

function BankTrade({
  view: { hand, rates, bank },
  canAct,
  play,
}: {
  view: View;
  canAct: boolean;
  play: (move: Move) => void;
}) {
  const [give, setGive] = useState<Resource>('wood');
  const [get, setGet] = useState<Resource>('brick');
  const isPossible = give !== get && hand[give] >= rates[give] && bank[get] > 0;
  return (
    <section aria-label="Trade with the bank" className="sfb-bank">
      <h3>Trade with the bank</h3>
      <label>
        Give
        <select value={give} onChange={(event) => setGive(event.target.value as Resource)}>
          {RESOURCES.map((resource) => (
            <option key={resource} value={resource}>
              {rates[resource]} {resource}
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
  const canReply = !isMine && !offer.replies[seat];
  const answer = (reply: Reply) => play({ type: 'reply', offer: offer.id, reply });

  if (canReply && isCountering) {
    return (
      <section aria-label="Trade offer" className="sfb-panel">
        <h3>Suggest a change</h3>
        <TradeForm
          hand={view.hand}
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
          {!canPay(view.hand, give) && (
            <p>You don't have those cards, but you can suggest a change.</p>
          )}
          <div className="sfb-buttons">
            <button
              type="button"
              disabled={!canAct || !canPay(view.hand, give)}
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
