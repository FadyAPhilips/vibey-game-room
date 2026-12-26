import type { BoardProps } from '@vibey/engine';
import { useState } from 'react';
import { colorOf, Icon } from './art.tsx';
import { CardPanel, describePlayed } from './CardPanel.tsx';
import { CARD_COST } from './cards.ts';
import './board.css';
import { Island } from './Island.tsx';
import { COSTS, type Hand, type Move, type Piece, type View } from './index.ts';
import { RESOURCES, type Resource } from './map.ts';
import { DiscardForm, describeRobbery, VictimChoice } from './RobberPanel.tsx';
import type { Target } from './robber.ts';
import { describeTrade, OpenOffer, TradeForm } from './TradePanel.tsx';

type Props = BoardProps<View, Move>;
const BUILDABLE: Piece[] = ['road', 'settlement', 'city'];

export function Board({ view, seat, players, canAct, play }: Props) {
  const [chosen, setChosen] = useState<Piece | null>(null);
  const [isOffering, setIsOffering] = useState(false);
  /** The hex chosen for the robber, while deciding whom to rob there. */
  const [target, setTarget] = useState<Target | null>(null);
  const { phase, spots, offer, lastTrade, robbery, targets } = view;
  const owed = phase.name === 'discarding' ? (phase.owed[seat] ?? 0) : 0;
  // Others can act too, to answer an offer, but only from the offer itself.
  const isMyTurn = canAct && seat === view.turn;

  // While placing or using road building there is only one thing to build, so it is chosen already.
  const placing =
    phase.name === 'roads' || (phase.name === 'placing' && phase.settlement !== null)
      ? 'road'
      : phase.name === 'placing'
        ? 'settlement'
        : null;
  const piece = placing ?? chosen;
  const canPlace = isMyTurn && piece !== null && spots[piece].length > 0;

  function pick(place: number) {
    if (!piece) return;
    setChosen(null);
    play(piece === 'road' ? { type: 'road', edge: place } : { type: piece, corner: place });
  }

  const isRobbing = isMyTurn && phase.name === 'robbing';
  function rob(hex: number, victim: number | null) {
    setTarget(null);
    play({ type: 'robber', hex, victim });
  }
  function pickHex(hex: number) {
    const picked = targets.find((option) => option.hex === hex);
    if (picked && picked.victims.length > 1) setTarget(picked);
    else rob(hex, picked?.victims[0] ?? null);
  }

  const places = isRobbing && !target ? targets.map(({ hex }) => hex) : null;
  return (
    <div className="sfb">
      {places ? (
        <Island view={view} spots={{ piece: 'robber', places }} onPick={pickHex} />
      ) : (
        <Island
          view={view}
          spots={canPlace ? { piece, places: spots[piece] } : null}
          onPick={pick}
        />
      )}
      <div className="sfb-side">
        {isMyTurn && !offer && !target && owed === 0 && (
          <p className="sfb-hint">{hintFor(view, canPlace ? piece : null)}</p>
        )}
        {view.roll && <Roll roll={view.roll} players={players} />}
        {view.played && <p>{describePlayed(view.played, players[view.turn])}</p>}
        {robbery && <p>{describeRobbery(robbery, players)}</p>}
        {lastTrade && <p>{describeTrade(lastTrade, players)}</p>}
        {isMyTurn && phase.name === 'rolling' && (
          <button type="button" onClick={() => play({ type: 'roll' })}>
            Roll the dice
          </button>
        )}

        <section aria-label="Your cards">
          <h3>Your cards</h3>
          <ul className="sfb-hand">
            {RESOURCES.map((resource) => (
              <li key={resource} className={view.hand[resource] === 0 ? 'sfb-none' : undefined}>
                <Icon resource={resource} />
                <strong>{view.hand[resource]}</strong>
                <span>{resource}</span>
              </li>
            ))}
          </ul>
        </section>

        {owed > 0 && (
          <DiscardForm
            hand={view.hand}
            owed={owed}
            disabled={!canAct}
            onSubmit={(cards) => play({ type: 'discard', cards })}
          />
        )}
        {isRobbing && target && (
          <VictimChoice
            victims={target.victims}
            players={players}
            onChoose={(victim) => rob(target.hex, victim)}
            onBack={() => setTarget(null)}
          />
        )}
        <CardPanel view={view} seat={seat} canAct={canAct} play={play} />
        {offer && (
          <OpenOffer
            key={offer.id}
            view={view}
            offer={offer}
            seat={seat}
            players={players}
            canAct={canAct}
            play={play}
          />
        )}
        {isMyTurn && phase.name === 'building' && !offer && isOffering && (
          <TradeForm
            hand={view.hand}
            submitLabel="Make offer"
            onSubmit={(terms) => {
              setIsOffering(false);
              play({ type: 'offer', terms });
            }}
            onClose={() => setIsOffering(false)}
          />
        )}
        {isMyTurn && phase.name === 'building' && !offer && !isOffering && (
          <>
            <section aria-label="Build" className="sfb-build">
              {BUILDABLE.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={chosen === option}
                  disabled={spots[option].length === 0}
                  onClick={() => setChosen(chosen === option ? null : option)}
                >
                  <span>{option}</span>
                  <Cost cost={COSTS[option]} />
                </button>
              ))}
              <button
                type="button"
                disabled={!view.canBuyCard}
                onClick={() => {
                  setChosen(null);
                  play({ type: 'buy' });
                }}
              >
                <span>Development card</span>
                <Cost cost={CARD_COST} />
              </button>
            </section>
            <button
              type="button"
              onClick={() => {
                setChosen(null);
                setIsOffering(true);
              }}
            >
              {players.length === 2 ? `Trade with ${players[1 - seat]}` : 'Trade with players'}
            </button>
            <BankTrade view={view} play={play} />
            <button
              type="button"
              onClick={() => {
                setChosen(null);
                play({ type: 'end' });
              }}
            >
              End turn
            </button>
          </>
        )}

        <Players view={view} seat={seat} players={players} />
      </div>
    </div>
  );
}

function hintFor({ phase }: View, piece: Piece | null) {
  if (phase.name === 'rolling') return 'Roll to start your turn.';
  if (phase.name === 'robbing') return 'Move the robber to another hex, and steal a card there.';
  if (phase.name === 'discarding') return null;
  if (phase.name === 'roads') {
    return phase.left === 2 ? 'Place 2 free roads.' : 'Place 1 more free road.';
  }
  if (phase.name === 'building') {
    return piece ? `Choose where to build your ${piece}.` : 'Build, trade, or end your turn.';
  }
  if (phase.settlement !== null) return 'Now place a road beside it.';
  return phase.round === 1
    ? 'Place your first settlement.'
    : 'Place your second settlement. It gives you a card from each hex it touches.';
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

function Roll({
  roll: { dice, gains },
  players,
}: {
  roll: NonNullable<View['roll']>;
  players: string[];
}) {
  const sum = dice[0] + dice[1];
  const gained = gains.flatMap((gain, seat) => {
    const got = RESOURCES.flatMap((r) => (gain[r] ? [`${gain[r]} ${r}`] : []));
    return got.length > 0 ? [`${players[seat]} got ${got.join(', ')}.`] : [];
  });
  return (
    <section aria-label="Latest roll" className="sfb-roll">
      <p>
        <span className="sfb-die">{dice[0]}</span>
        <span className="sfb-die">{dice[1]}</span> Rolled <strong>{sum}</strong>
      </p>
      <p>
        {gained.length > 0
          ? gained.join(' ')
          : sum === 7
            ? 'The robber moves, and anyone with more than 7 cards discards half.'
            : 'Nobody got anything.'}
      </p>
    </section>
  );
}

function BankTrade({ view: { hand, rates, bank }, play }: { view: View; play: Props['play'] }) {
  const [give, setGive] = useState<Resource>('wood');
  const [get, setGet] = useState<Resource>('brick');
  const isPossible = give !== get && hand[give] >= rates[give] && bank[get] > 0;
  return (
    <section aria-label="Trade with the bank" className="sfb-trade">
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
        disabled={!isPossible}
        onClick={() => play({ type: 'trade', give, get })}
      >
        Trade
      </button>
    </section>
  );
}

function Players({ view, seat, players }: { view: View; seat: number; players: string[] }) {
  return (
    <table className="sfb-players">
      <thead>
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Points</th>
          <th scope="col">Cards</th>
          <th scope="col" title="Development cards">
            Dev
          </th>
        </tr>
      </thead>
      <tbody>
        {view.players.map(({ points, cards, developmentCards, knights, roadLength }, player) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
          <tr key={player} className={player === view.turn ? 'sfb-turn' : undefined}>
            <th scope="row">
              <span className="sfb-swatch" style={{ background: colorOf(player) }} />
              {players[player]}
              {player === seat && ' (you)'}
              <small>
                <Award
                  label="Road"
                  title="Longest road"
                  count={roadLength}
                  isHolder={view.longestRoad === player}
                />
                {' · '}
                <Award
                  label="Knights"
                  title="Largest army"
                  count={knights}
                  isHolder={view.largestArmy === player}
                />
              </small>
            </th>
            <td className="sfb-points">
              {points} of {view.target}
            </td>
            <td>{cards}</td>
            <td>{developmentCards}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Holding an award is worth 2 points, so it stands out. */
function Award({
  label,
  title,
  count,
  isHolder,
}: {
  label: string;
  title: string;
  count: number;
  isHolder: boolean;
}) {
  return isHolder ? (
    <strong className="sfb-award">
      {title} {count}
    </strong>
  ) : (
    <span>
      {label} {count}
    </span>
  );
}
