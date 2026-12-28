import { Avatar } from '@vibey/avatars/ui';
import type { BoardProps } from '@vibey/engine';
import { useState } from 'react';
import { aboutCard } from './about.ts';
import { CardFace, ColorSymbol, Direction } from './art.tsx';
import './board.css';
import { COLORS, isWild, nameOf, sorted } from './cards.ts';
import { type Card, choicesFor, type Move, type News, type View, type Waiting } from './index.ts';
import { asVariables, countOf, Players, placeOf } from './Players.tsx';
import { RoundEnd } from './RoundEnd.tsx';
import { useSounds } from './sounds.ts';
import { Tip, useTip } from './Tip.tsx';

export function Board({
  view,
  seat,
  players,
  pictures,
  status,
  canAct,
  play,
  playSound,
}: BoardProps<View, Move>) {
  useSounds(view.news, seat, playSound);
  /** The card that is waiting for a player or a colour to be chosen. */
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const tip = useTip();
  const isOver = view.allHands !== null;
  const others = players
    .map((_, player) => player)
    .filter((player) => player !== seat && !view.left.includes(player));
  /** Who a card is meant for when there is no choice. */
  const only = others.length === 1 ? (others[0] ?? null) : null;
  const isMyTurn = canAct && !isOver && view.turn === seat;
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
  const isNext = !isOver && view.next === seat;
  const waitingHint = playable.length > 0 ? 'You can jump in!' : isNext && "You're next.";
  const asksPlayer = choice?.target && chosen === null;

  const playedBy = view.news.findLast((news) => news.type === 'play')?.seat ?? seat;
  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  const isBreak = view.roundOver !== null && !view.isMatchOver;
  const isReady = view.roundOver?.ready.includes(seat) ?? false;
  const waitingFor = others.filter((player) => !view.roundOver?.ready.includes(player));
  return (
    <div className={`moja ${modeClass(view)}`} {...tip.handlers}>
      <div className="moja-room">
        <Players
          view={view}
          seat={seat}
          players={players}
          pictures={pictures}
          onCatch={canAct ? (player) => send({ type: 'catch', seat: player }) : undefined}
        />
        <section aria-label="Table" className={`moja-table moja-${view.color}`}>
          {!isOver && <Direction direction={view.direction} />}
          <button
            type="button"
            className="moja-draw"
            disabled={!isMyTurn || view.hasDrawn}
            onClick={() => send({ type: 'draw' })}
          >
            <span className="moja-pile">
              <span className="moja-card moja-back" aria-hidden="true">
                <span>{view.waiting?.type === 'stack' ? `+${view.waiting.count}` : 'moja'}</span>
              </span>
            </span>
            <span>{view.waiting ? takeLabel(view.waiting) : 'Draw a card'}</span>
            <small>{view.drawLeft} left</small>
          </button>
          <div className="moja-top">
            <span className="moja-words">Top card: </span>
            {/* A new card comes from whoever played it. */}
            <span className="moja-pile">
              <span
                key={view.top.id}
                className="moja-played"
                style={asVariables(placeOf(playedBy, seat, players.length))}
              >
                <CardFace card={view.top} view={view} />
              </span>
            </span>
            <span className="moja-color">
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
      </div>

      <section aria-label="Your cards" className={isMyTurn ? 'moja-mine moja-turn' : 'moja-mine'}>
        <div className="moja-bar">
          <Avatar picture={pictures[seat] ?? 'sheep'} className="moja-avatar" />
          <div>
            <h2 role="status">
              {isBreak && view.roundOver
                ? `${nameFor(view.roundOver.winner)} won round ${view.round}`
                : status}
            </h2>
            <p>
              {isMyTurn && hintFor(view)}
              {isBreak && isReady && `Waiting for ${waitingFor.map(nameFor).join(', ')}.`}
              {isBreak && !isReady && 'The next round starts by itself when time runs out.'}
              {!isMyTurn && !isOver && waitingHint}
            </p>
          </div>
          {view.pointLimit > 0 && !isOver && (
            <span className="moja-total">
              <strong>{countOf(view.totals[seat] ?? 0, 'point')}</strong>
              <small>{view.pointLimit} loses</small>
            </span>
          )}
          {isBreak && !isReady && (
            <button type="button" disabled={!canAct} onClick={() => send({ type: 'ready' })}>
              Next round
            </button>
          )}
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
            {pending.face !== 'wild' && <p>{aboutCard(pending, view)}</p>}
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
        {view.roundOver && <RoundEnd view={view} seat={seat} players={players} />}
        <ul className="moja-hand" hidden={view.roundOver !== null}>
          {sorted(view.hand).map((card) => (
            <li key={card.id}>
              <button
                type="button"
                // Not "disabled", so that a card that can't be played can still be explained.
                aria-disabled={!playable.includes(card.id)}
                aria-description={aboutCard(card, view)}
                className={cardClass(isMyTurn, playable.includes(card.id))}
                onClick={() => playable.includes(card.id) && choose(card)}
              >
                <CardFace card={card} view={view} />
              </button>
            </li>
          ))}
        </ul>
        {isOver && !view.roundOver && <LeftOver view={view} seat={seat} players={players} />}
      </section>
      {tip.card && !pending && <Tip card={tip.card} />}
    </div>
  );
}

function modeClass({ pointLimit, roundOver }: View) {
  if (roundOver) return 'moja-break';
  return pointLimit > 0 ? 'moja-scored' : '';
}

/** On their turn, cards that can't be played are dimmed. Otherwise, only a card to jump in with stands out. */
function cardClass(isMyTurn: boolean, isPlayable: boolean) {
  if (isMyTurn) return isPlayable ? undefined : 'moja-dim';
  return isPlayable ? 'moja-jump' : undefined;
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
              <CardFace key={card.id} card={card} view={view} />
            ))}
          </li>
        ),
      )}
    </ul>
  );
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

const cardCount = (count: number) => countOf(count, 'card');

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
    case 'round':
      return `${who} won round ${news.round}.`;
    case 'deal':
      return `Round ${news.round} is dealt. ${who} ${goes(news.seat)} first.`;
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
