import type { BoardProps } from '@vibey/engine';
import { useState } from 'react';
import { CardFace, ColorSymbol } from './art.tsx';
import './board.css';
import { actsAs, COLORS, isWild, nameOf, sorted } from './cards.ts';
import { type Card, choicesFor, type Move, type News, type View, type Waiting } from './index.ts';
import { aboutSpecial } from './specials.ts';

export function Board({ view, seat, players, status, canAct, play }: BoardProps<View, Move>) {
  /** The card that is waiting for a player or a colour to be chosen. */
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const isOver = view.allHands !== null;
  const others = players
    .map((_, player) => player)
    .filter((player) => player !== seat && !view.left.includes(player));
  /** Who a card is meant for when there is no choice. */
  const only = others.length === 1 ? (others[0] ?? null) : null;
  const isMyTurn = canAct && view.turn === seat;
  const playable = canAct ? view.playable : [];
  const pending = view.hand.find((card) => card.id === pendingId && playable.includes(card.id));

  const needs = (card: Card) => choicesFor(view.rules, card, view.acting, view.hand.length);

  function open(id: number | null) {
    setPendingId(id);
    setTarget(null);
  }
  function send(move: Move) {
    open(null);
    play(move);
  }
  function choose(card: Card) {
    const { color, target: needsTarget } = needs(card);
    if (color || (needsTarget && only === null)) {
      open(card.id === pendingId ? null : card.id);
    } else {
      send({ type: 'play', card: card.id, color: null, target: needsTarget ? only : null });
    }
  }
  const choice = pending && needs(pending);
  // Whoever was chosen may have left since.
  const chosen = target !== null && others.includes(target) ? target : only;
  const asksPlayer = choice?.target && chosen === null;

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
            {view.waiting?.type === 'stack' ? `+${view.waiting.count}` : 'moja'}
          </span>
          <span>{view.waiting ? takeLabel(view.waiting) : 'Draw a card'}</span>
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
          {view.acting.face !== view.top.face && <small>Copy of {nameOf(view.acting)}</small>}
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
        {pending && (
          <fieldset className="moja-choose">
            <legend>{asksPlayer ? 'Choose a player' : 'Choose a colour'}</legend>
            <p>{aboutCard(pending, view)}</p>
            {asksPlayer
              ? others.map((player) => (
                  <button
                    key={player}
                    type="button"
                    onClick={() => {
                      if (choice.color) setTarget(player);
                      else send({ type: 'play', card: pending.id, color: null, target: player });
                    }}
                  >
                    {players[player]} ({view.counts[player]})
                  </button>
                ))
              : COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`moja-${color}`}
                    onClick={() => send({ type: 'play', card: pending.id, color, target: chosen })}
                  >
                    <ColorSymbol color={color} />
                    {color}
                  </button>
                ))}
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
  function playerClass(player: number) {
    if (view.left.includes(player)) return 'moja-gone';
    return !isOver && player === view.turn ? 'moja-turn' : undefined;
  }
  return (
    <section aria-label="Players" className="moja-players">
      <ul>
        {order.map((player) => (
          <li key={player} className={playerClass(player)}>
            <strong>
              {players[player]}
              {player === seat && ' (you)'}
            </strong>
            <span>
              {view.left.includes(player) ? 'Left' : cardCount(view.counts[player] ?? 0)}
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

/** What the card they are about to play will do, where that isn't obvious. */
function aboutCard(card: Card, { acting }: View) {
  const { face } = actsAs(card, acting);
  const about = face === '7' ? 'Swap hands with them.' : aboutSpecial(face)?.description;
  return card.face === 'mirror' ? `A copy of ${nameOf(acting)}. ${about ?? ''}` : about;
}

const takeLabel = (waiting: Waiting) =>
  waiting.type === 'stack' ? `Take ${waiting.count} cards` : `Draw until ${waiting.color}`;

function hintFor({ hasDrawn, playable, waiting }: View) {
  if (hasDrawn) return 'You can play the card you drew, or keep it.';
  if (waiting) {
    return playable.length > 0
      ? 'Answer with one of your cards, or draw.'
      : "You can't answer this, so you have to draw.";
  }
  return playable.length > 0 ? 'Play a card, or draw one.' : 'Nothing matches. Draw a card.';
}

const cardCount = (count: number) => (count === 1 ? '1 card' : `${count} cards`);

function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  /** For the middle of a sentence. */
  const whom = (seat: number) => (nameFor(seat) === 'You' ? 'you' : nameFor(seat));
  const goes = (seat: number) => (nameFor(seat) === 'You' ? 'go' : 'goes');
  switch (news.type) {
    case 'keep':
      return `${who} kept the card.`;
    case 'call':
      return `${who} called “Moja!”`;
    case 'timeout':
      return `${who} ran out of time.`;
    case 'leave':
      return `${who} left. Their cards are back in the draw pile.`;
    case 'catch':
      return `${who} caught ${whom(news.victim)} not calling: ${cardCount(news.took)} extra.`;
    case 'take':
      return `${who} took ${cardCount(news.count)}.`;
    case 'draw':
      if (news.count === 0) return `${who} passed: no cards are left to draw.`;
      return `${who} drew ${news.count === 1 ? 'a card' : cardCount(news.count)}.`;
  }
  const { card, color, jumpedIn, missed, swapped, passed, waiting } = news;
  const verb = jumpedIn ? 'jumped in with' : 'played';
  const as = news.copied ?? card;
  const copy = news.copied ? `, a copy of ${nameOf(news.copied)}` : '';
  const chose = isWild(as) ? ` and chose ${color}` : '';
  const parts = [`${who} ${verb} ${nameOf(card)}${copy}${chose}.`];
  if (swapped !== null) parts.push(`${who} swapped hands with ${whom(swapped)}.`);
  if (passed) parts.push('Every hand moved along.');
  if (news.dealt) parts.push('All cards were dealt again.');
  if (news.dropped > 0) parts.push(`${who} got rid of ${cardCount(news.dropped)}.`);
  if (news.sentTo !== null) parts.push(`${nameFor(news.sentTo)} ${goes(news.sentTo)} next.`);
  if (news.drew.length > 0) {
    const each = news.drew.map(({ seat, count }) => `${whom(seat)} ${count}`);
    parts.push(`Cards drawn: ${each.join(', ')}.`);
  }
  if (waiting?.type === 'stack') parts.push(`${waiting.count} cards are waiting.`);
  if (waiting?.type === 'roulette') parts.push(`The next player draws until ${waiting.color}.`);
  if (missed) {
    const victim = nameFor(missed.seat);
    const isMe = victim === 'You';
    const took = missed.took > 0 ? ` ${isMe ? 'take' : 'takes'} ${cardCount(missed.took)} and` : '';
    parts.push(`${victim}${took} ${isMe ? 'miss your' : 'misses their'} turn.`);
  }
  return parts.join(' ');
}
