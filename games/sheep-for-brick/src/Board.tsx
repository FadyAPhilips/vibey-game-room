import { type BoardProps, SPECTATOR } from '@vibey/engine';
import { type ReactNode, useState } from 'react';
import { Icon } from './art.tsx';
import { Bank } from './Bank.tsx';
import './board.css';
import { ResourceFace } from './CardFace.tsx';
import { CardDetails, HeldCards, Kind, TakeForm, Tip } from './CardPanel.tsx';
import { CARD_COST, type Card } from './cards.ts';
import { DiceRoll } from './DiceRoll.tsx';
import { lastRoll, useRoll, useSounds } from './feedback.ts';
import { Island } from './Island.tsx';
import { COSTS, type Hand, type Move, type Piece, type View } from './index.ts';
import { describeEntry, LogPanel } from './LogPanel.tsx';
import { fillsTopLeft, RESOURCES } from './map.ts';
import { choiceFor } from './merchant.ts';
import { PlayerCards } from './PlayerCards.tsx';
import { DiscardForm, PieceChoice, VictimChoice } from './RobberPanel.tsx';
import type { Target } from './robber.ts';
import { OpenOffer, TradePanel } from './TradePanel.tsx';

type Props = BoardProps<View, Move>;
const BUILDABLE: Piece[] = ['road', 'settlement', 'city'];

export function Board(props: Props) {
  const { seat, players, pictures, showLog, play, playSound } = props;
  const { view, status, rolling } = useRoll(props.view, props.status);
  const canAct = props.canAct && !rolling;
  useSounds(view.log, seat, rolling !== null, playSound);
  /** Only what happens from now on is worth an animation. */
  const [firstId] = useState(view.log.at(-1)?.id ?? 0);
  const [chosen, setChosen] = useState<Piece | null>(null);
  const [isTrading, setIsTrading] = useState(false);
  const [openCard, setOpenCard] = useState<Card | null>(null);
  /** The hex chosen for the robber, while deciding whom to rob there. */
  const [target, setTarget] = useState<Target | null>(null);
  /** What a knight moves, when there is a choice. */
  const [knightMoves, setKnightMoves] = useState<'robber' | 'merchant' | null>(null);
  const [turn, setTurn] = useState(view.turn);
  const { phase, spots, offer, targets, merchantSpots, log } = view;
  const owed = phase.name === 'discarding' ? (phase.owed[seat] ?? 0) : 0;
  // Others can act too, to answer an offer or discard. `canAct` is also false for a moment while a
  // move is being sent, so what is shown depends on whose turn it is instead.
  const isMyTurn = seat === view.turn;
  const isBuilding = isMyTurn && phase.name === 'building' && !offer;

  // While placing or using road building there is only one thing to build, so it is chosen already.
  const placing =
    phase.name === 'roads' || (phase.name === 'placing' && phase.settlement !== null)
      ? 'road'
      : phase.name === 'placing'
        ? 'settlement'
        : null;
  const piece = placing ?? (isBuilding ? chosen : null);
  const canPlace = canAct && isMyTurn && piece !== null && spots[piece].length > 0;

  function pick(place: number) {
    if (!piece) return;
    setChosen(null);
    play(piece === 'road' ? { type: 'road', edge: place } : { type: piece, corner: place });
  }
  /** Only one thing is open at a time. */
  function open(next: { piece?: Piece; trade?: boolean; card?: Card }) {
    setChosen(next.piece && next.piece !== chosen ? next.piece : null);
    setIsTrading(next.trade === true && !isTrading);
    setOpenCard(next.card && next.card !== openCard ? next.card : null);
  }
  const send = (move: Move) => {
    open({});
    play(move);
  };

  // A turn can end by itself when time runs out. Nothing half done may carry over to the next.
  if (turn !== view.turn) {
    setTurn(view.turn);
    setTarget(null);
    setKnightMoves(null);
    open({});
  }

  const choices = choiceFor(view, seat);
  const isRobbing = canAct && isMyTurn && phase.name === 'robbing';
  const hasMerchant = merchantSpots.length > 0;
  /** The piece to move. Null until a knight's player has chosen, if there is a choice. */
  const moving = !hasMerchant ? 'robber' : targets.length === 0 ? 'merchant' : knightMoves;
  function rob(hex: number, victim: number | null) {
    setTarget(null);
    setKnightMoves(null);
    play({ type: 'robber', hex, victim });
  }
  function pickHex(hex: number) {
    const picked = targets.find((option) => option.hex === hex);
    if (picked && picked.victims.length > 1) setTarget(picked);
    else rob(hex, picked?.victims[0] ?? null);
  }

  const nameOf = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  const latest = log.at(-1);
  const roll = lastRoll(log);
  const freshRoll = roll && roll.id > firstId ? roll : null;
  const robberSpots =
    isRobbing && !target && moving === 'robber' ? targets.map(({ hex }) => hex) : null;

  /** The most urgent thing to deal with. */
  function panel(): ReactNode {
    if (owed > 0) {
      return (
        <DiscardForm
          hand={view.hand}
          owed={owed}
          disabled={!canAct}
          onSubmit={(cards) => play({ type: 'discard', cards })}
        />
      );
    }
    if (choices > 0) {
      return (
        <section aria-label="The Merchant" className="sfb-panel">
          <h3>The Merchant pays you</h3>
          <p>Choose {choices === 1 ? 'any resource' : `any ${choices} resources`}.</p>
          <TakeForm
            bank={view.bank}
            count={choices}
            disabled={!canAct}
            onSubmit={(cards) => play({ type: 'choose', cards })}
          />
        </section>
      );
    }
    // It closes before choosing a hex, because it covers some of them.
    if (isRobbing && !moving) return <PieceChoice onChoose={setKnightMoves} />;
    if (isRobbing && target) {
      return (
        <VictimChoice
          victims={target.victims}
          players={players}
          onChoose={(victim) => rob(target.hex, victim)}
          onBack={() => setTarget(null)}
        />
      );
    }
    if (offer) {
      return (
        <OpenOffer
          key={offer.id}
          view={view}
          offer={offer}
          seat={seat}
          players={players}
          canAct={canAct}
          play={play}
        />
      );
    }
    if (isBuilding && isTrading) {
      return (
        <TradePanel
          view={view}
          seat={seat}
          canAct={canAct}
          offerLabel={players.length === 2 ? `Offer to ${players[1 - seat]}` : 'Offer to everyone'}
          play={play}
          onOffer={(terms) => send({ type: 'offer', terms })}
          onClose={() => setIsTrading(false)}
        />
      );
    }
    if (openCard && view.held.some(({ card }) => card === openCard)) {
      return (
        <CardDetails
          key={openCard}
          card={openCard}
          view={view}
          seat={seat}
          canAct={canAct}
          play={play}
          onClose={() => setOpenCard(null)}
        />
      );
    }
    return null;
  }

  const hint = isMyTurn && canAct && !offer && !target ? hintFor(view, piece, moving) : null;
  return (
    <div className="sfb">
      {showLog && <LogPanel log={log} nameOf={nameOf} />}
      <div className={fillsTopLeft(view.hexes) ? 'sfb-sea sfb-strip' : 'sfb-sea'}>
        {robberSpots ? (
          <Island
            view={view}
            freshRoll={freshRoll}
            spots={{ piece: 'robber', places: robberSpots }}
            onPick={pickHex}
          />
        ) : isRobbing && moving === 'merchant' ? (
          <Island
            view={view}
            freshRoll={freshRoll}
            spots={{ piece: 'merchant', places: merchantSpots }}
            onPick={(hex) => {
              setKnightMoves(null);
              play({ type: 'merchant', hex });
            }}
          />
        ) : (
          <Island
            view={view}
            freshRoll={freshRoll}
            spots={canPlace ? { piece, places: spots[piece] } : null}
            onPick={pick}
          />
        )}
        {rolling && <DiceRoll key={rolling.id} dice={rolling.dice} />}
        <div className={isMyTurn ? 'sfb-status sfb-mine' : 'sfb-status'}>
          <h2 role="status">{status}</h2>
          {view.roll && <Dice dice={view.roll.dice} />}
          {hint && <p>{hint}</p>}
          {!showLog && latest && <p className="sfb-latest">{describeEntry(latest, nameOf)}</p>}
        </div>
        {panel()}
      </div>
      <div className="sfb-side-bar">
        <PlayerCards
          view={view}
          seat={seat}
          players={players}
          pictures={pictures}
          freshRoll={freshRoll}
        />
        <Bank view={view} />
      </div>

      {seat !== SPECTATOR && (
        <div className="sfb-bar">
          <section aria-label="Your cards">
            <h3>Your cards</h3>
            <ul className="sfb-hand">
              {RESOURCES.map((resource) => {
                const gain = freshRoll?.gains[seat]?.[resource];
                return (
                  <li
                    key={gain ? `${resource} ${freshRoll?.id}` : resource}
                    className={view.hand[resource] === 0 ? 'sfb-none' : undefined}
                    data-gain={gain ? `+${gain}` : undefined}
                  >
                    <Kind count={view.hand[resource]} name={resource}>
                      <ResourceFace resource={resource} />
                    </Kind>
                  </li>
                );
              })}
              {view.rules?.catchUp && (
                <li className={view.tokens?.[seat] ? undefined : 'sfb-none'}>
                  <Kind count={view.tokens?.[seat] ?? 0} name="tokens">
                    <ResourceFace resource="token" />
                  </Kind>
                </li>
              )}
            </ul>
          </section>
          <HeldCards view={view} open={openCard} onOpen={(card) => open({ card })} />
          <section aria-label="Actions" className="sfb-actions">
            <h3>Actions</h3>
            <div>
              {BUILDABLE.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={piece === option}
                  disabled={!canAct || !isBuilding || spots[option].length === 0}
                  onClick={() => open({ piece: option })}
                >
                  <span>{option}</span>
                  <Cost cost={COSTS[option]} />
                  <Left count={view.players[seat]?.left[option] ?? 0} />
                </button>
              ))}
              <Tip text="A random card: a knight, a victory point, road building, year of plenty or monopoly.">
                <button
                  type="button"
                  disabled={!canAct || !isBuilding || !view.canBuyCard}
                  onClick={() => send({ type: 'buy' })}
                >
                  <span>Development card</span>
                  <Cost cost={CARD_COST} />
                  <Left count={view.deckLeft} />
                </button>
              </Tip>
              <button
                type="button"
                className="sfb-trade"
                aria-pressed={isTrading}
                disabled={!canAct || !isBuilding}
                onClick={() => open({ trade: true })}
              >
                Trade
              </button>
              {isMyTurn && phase.name === 'rolling' && (
                <button
                  type="button"
                  className="sfb-main sfb-roll"
                  disabled={!canAct}
                  onClick={() => send({ type: 'roll' })}
                >
                  <svg viewBox="0 0 34 16" aria-hidden="true">
                    <rect x="1" y="1" width="14" height="14" rx="3" />
                    <rect x="19" y="1" width="14" height="14" rx="3" />
                    <path d="M5 5h0M11 11h0M8 8h0M23 5h0M29 5h0M23 11h0M29 11h0" />
                  </svg>
                  Roll the dice
                </button>
              )}
              {isRobbing && hasMerchant && moving && targets.length > 0 && (
                <button
                  type="button"
                  className="sfb-main"
                  onClick={() => {
                    setTarget(null);
                    setKnightMoves(moving === 'robber' ? 'merchant' : 'robber');
                  }}
                >
                  Move the {moving === 'robber' ? 'Merchant' : 'robber'} instead
                </button>
              )}
              {isMyTurn && phase.name === 'building' && (
                <button
                  type="button"
                  className="sfb-main"
                  disabled={!canAct || Boolean(offer)}
                  onClick={() => send({ type: 'end' })}
                >
                  End turn
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function hintFor(
  { phase, rules }: View,
  piece: Piece | null,
  moving: 'robber' | 'merchant' | null,
) {
  switch (phase.name) {
    case 'rolling':
      return 'Roll to start your turn.';
    case 'robbing':
      if (!moving) return 'Choose what your knight moves.';
      if (moving === 'merchant') return 'Move the Merchant to another hex.';
      return rules?.protectTrailing
        ? 'Move the robber and steal a card. Hexes of players with 2 points or fewer are protected.'
        : 'Move the robber to another hex, and steal a card there.';
    case 'discarding':
    case 'choosing':
      return null;
    case 'roads':
      return phase.left === 2 ? 'Place 2 free roads.' : 'Place 1 more free road.';
    case 'building':
      return piece ? `Choose where to build your ${piece}.` : 'Build, trade, or end your turn.';
    case 'placing':
      if (phase.settlement !== null) return 'Now place a road beside it.';
      return phase.round === 1
        ? 'Place your first settlement.'
        : 'Place your second settlement. It gives you a card from each hex it touches.';
  }
}

/** How many of a piece this player can still build, or how many cards the deck still has. */
function Left({ count }: { count: number }) {
  return (
    <span className="sfb-left" title={`${count} left`}>
      {count}
      <span className="sfb-words"> left</span>
    </span>
  );
}

function Cost({ cost }: { cost: Partial<Hand> }) {
  const icons = RESOURCES.flatMap((resource) =>
    Array.from({ length: cost[resource] ?? 0 }, (_, i) => ({ resource, key: resource + i })),
  );
  const words = RESOURCES.flatMap((r) => (cost[r] ? [`${cost[r]} ${r}`] : [])).join(', ');
  return (
    <span className="sfb-cost">
      <span className="sfb-words">costs {words}</span>
      {icons.map(({ resource, key }) => (
        <Icon key={key} resource={resource} />
      ))}
    </span>
  );
}

function Dice({ dice: [first, second] }: { dice: [number, number] }) {
  return (
    <section aria-label="Latest roll">
      <span className="sfb-die">{first}</span>
      <span className="sfb-die">{second}</span> Rolled <strong>{first + second}</strong>
    </section>
  );
}
