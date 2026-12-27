import type { BoardProps } from '@vibey/engine';
import { useState } from 'react';
import { CardFace, ColorSymbol } from './art.tsx';
import './board.css';
import { COLORS, isWild, nameOf, sorted } from './cards.ts';
import { type Card, type Move, type News, needsSwap, type View } from './index.ts';

export function Board({ view, seat, players, status, canAct, play }: BoardProps<View, Move>) {
  /** The card that is waiting for a colour or a player to swap with. */
  const [pendingId, setPendingId] = useState<number | null>(null);
  const isOver = view.allHands !== null;
  const isMyTurn = canAct && view.turn === seat;
  const playable = canAct ? view.playable : [];
  const pending = view.hand.find((card) => card.id === pendingId && playable.includes(card.id));

  function send(move: Move) {
    setPendingId(null);
    play(move);
  }
  function choose(card: Card) {
    const others = players.flatMap((_, player) => (player === seat ? [] : [player]));
    const swaps = needsSwap(view.rules, card, view.hand.length);
    if (isWild(card) || (swaps && others.length > 1)) {
      setPendingId(card.id === pendingId ? null : card.id);
    } else {
      const swap = swaps ? (others[0] as number) : null;
      send({ type: 'play', card: card.id, color: null, swap });
    }
  }

  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  return (
    <div className="moja">
      <Players
        view={view}
        seat={seat}
        players={players}
        onCatch={canAct ? (player) => send({ type: 'catch', seat: player }) : undefined}
      />

      <section aria-label="Table" className="moja-table">
        <button
          type="button"
          className="moja-draw"
          disabled={!isMyTurn || view.hasDrawn}
          onClick={() => send({ type: 'draw' })}
        >
          <span className="moja-card moja-back" aria-hidden="true">
            {view.stack > 0 ? `+${view.stack}` : 'moja'}
          </span>
          <span>{view.stack > 0 ? `Take ${view.stack} cards` : 'Draw a card'}</span>
          <small>{view.drawLeft} left</small>
        </button>
        <div className="moja-top">
          <span className="moja-words">Top card: </span>
          <CardFace card={view.top} />
          <span className={`moja-color moja-${view.color}`}>
            <span className="moja-words">Colour to match: </span>
            <ColorSymbol color={view.color} />
            {view.color}
          </span>
        </div>
      </section>

      <ul aria-label="Latest moves" className="moja-news" aria-live="polite">
        {view.news.length === 0 && <li>The cards are dealt.</li>}
        {view.news.map((news) => (
          <li key={news.id}>{describe(news, nameFor)}</li>
        ))}
      </ul>

      <section aria-label="Your cards" className="moja-mine">
        <div className="moja-bar">
          <h2 role="status">{status}</h2>
          {isMyTurn && <p>{hintFor(view)}</p>}
          {!isMyTurn && playable.length > 0 && <p>You can jump in!</p>}
          {isMyTurn && view.hasDrawn && (
            <button type="button" onClick={() => send({ type: 'keep' })}>
              Keep it
            </button>
          )}
          {/* Always there, so that it doesn't remind anyone to call. */}
          {!isOver && (
            <button
              type="button"
              className="moja-call"
              disabled={!canAct}
              // Keeps a chosen wild card or 7 open, as people call just before playing it.
              onClick={() => play({ type: 'call' })}
            >
              Moja!
            </button>
          )}
        </div>
        {pending && isWild(pending) && (
          <fieldset className="moja-choose">
            <legend>Choose a colour</legend>
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`moja-${color}`}
                onClick={() => send({ type: 'play', card: pending.id, color, swap: null })}
              >
                <ColorSymbol color={color} />
                {color}
              </button>
            ))}
          </fieldset>
        )}
        {pending && !isWild(pending) && (
          <fieldset className="moja-choose">
            <legend>Swap hands with</legend>
            {players.map((name, player) =>
              player === seat ? null : (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: players are known by their seat
                  key={player}
                  type="button"
                  onClick={() =>
                    send({ type: 'play', card: pending.id, color: null, swap: player })
                  }
                >
                  {name} ({view.counts[player]})
                </button>
              ),
            )}
          </fieldset>
        )}
        <ul className="moja-hand">
          {sorted(view.hand).map((card) => (
            <li key={card.id}>
              <button
                type="button"
                disabled={!playable.includes(card.id)}
                className={cardClass(isMyTurn, playable.includes(card.id))}
                onClick={() => choose(card)}
              >
                <CardFace card={card} />
              </button>
            </li>
          ))}
        </ul>
        {isOver && <LeftOver view={view} seat={seat} players={players} />}
      </section>
    </div>
  );
}

/** On their turn, cards that can't be played are dimmed. Otherwise, only a card to jump in with stands out. */
function cardClass(isMyTurn: boolean, isPlayable: boolean) {
  if (isMyTurn) return isPlayable ? undefined : 'moja-dim';
  return isPlayable ? 'moja-jump' : undefined;
}

/** Everyone in seat order, starting with this player. */
function Players({
  view,
  seat,
  players,
  onCatch,
}: {
  view: View;
  seat: number;
  players: string[];
  /** Left out while this player can't act. */
  onCatch: ((player: number) => void) | undefined;
}) {
  const order = players.map((_, i) => (seat + i) % players.length);
  const isOver = view.allHands !== null;
  return (
    <section aria-label="Players" className="moja-players">
      <ul>
        {order.map((player) => (
          <li key={player} className={!isOver && player === view.turn ? 'moja-turn' : undefined}>
            <strong>
              {players[player]}
              {player === seat && ' (you)'}
            </strong>
            <span>
              {view.counts[player]} {view.counts[player] === 1 ? 'card' : 'cards'}
              {view.called.includes(player) && ' · Moja!'}
            </span>
            {onCatch && view.canCatch === player && (
              <button type="button" onClick={() => onCatch(player)}>
                Catch {players[player]}!
              </button>
            )}
          </li>
        ))}
      </ul>
      {!isOver && (
        <p>
          <span aria-hidden="true">{view.direction === 1 ? '→' : '←'} </span>
          Next: {view.next === seat ? 'you' : players[view.next]}
        </p>
      )}
    </section>
  );
}

/** What the others still held at the end. */
function LeftOver({ view, seat, players }: { view: View; seat: number; players: string[] }) {
  return (
    <ul aria-label="Cards left" className="moja-left">
      {view.allHands?.map((hand, player) =>
        player === seat || hand.length === 0 ? null : (
          // biome-ignore lint/suspicious/noArrayIndexKey: players are known by their seat
          <li key={player}>
            <strong>{players[player]}</strong>
            {sorted(hand).map((card) => (
              <CardFace key={card.id} card={card} />
            ))}
          </li>
        ),
      )}
    </ul>
  );
}

function hintFor({ hasDrawn, playable, stack }: View) {
  if (hasDrawn) return 'You can play the card you drew, or keep it.';
  if (stack > 0) {
    return playable.length > 0
      ? `Answer with a draw card, or take ${stack}.`
      : `You can't answer. Take ${stack} cards.`;
  }
  return playable.length > 0 ? 'Play a card, or draw one.' : 'Nothing matches. Draw a card.';
}

const cardCount = (count: number) => (count === 1 ? '1 card' : `${count} cards`);

function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  /** For the middle of a sentence. */
  const whom = (seat: number) => (nameFor(seat) === 'You' ? 'you' : nameFor(seat));
  switch (news.type) {
    case 'keep':
      return `${who} kept the card.`;
    case 'call':
      return `${who} called “Moja!”`;
    case 'catch':
      return `${who} caught ${whom(news.victim)} not calling: ${cardCount(news.took)} extra.`;
    case 'take':
      return `${who} took ${cardCount(news.count)}.`;
    case 'draw':
      if (news.count === 0) return `${who} passed: no cards are left to draw.`;
      return `${who} drew ${news.count === 1 ? 'a card' : cardCount(news.count)}.`;
  }
  const { card, color, jumpedIn, missed, swapped, passed, stack } = news;
  const verb = jumpedIn ? 'jumped in with' : 'played';
  const parts = [`${who} ${verb} ${nameOf(card)}${isWild(card) ? ` and chose ${color}` : ''}.`];
  if (swapped !== null) parts.push(`${who} swapped hands with ${whom(swapped)}.`);
  if (passed) parts.push('Every hand moved along.');
  if (stack > 0) parts.push(`${stack} cards are waiting.`);
  if (missed) {
    const victim = nameFor(missed.seat);
    const isMe = victim === 'You';
    const took = missed.took > 0 ? ` ${isMe ? 'take' : 'takes'} ${cardCount(missed.took)} and` : '';
    parts.push(`${victim}${took} ${isMe ? 'miss your' : 'misses their'} turn.`);
  }
  return parts.join(' ');
}
