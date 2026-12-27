import type { BoardProps } from '@vibey/engine';
import { useState } from 'react';
import { CardFace, ColorSymbol } from './art.tsx';
import './board.css';
import { COLORS, isWild, nameOf, sorted } from './cards.ts';
import type { Card, Move, News, View } from './index.ts';

export function Board({ view, seat, players, status, canAct, play }: BoardProps<View, Move>) {
  /** The wild card that is waiting for a colour. */
  const [wildId, setWildId] = useState<number | null>(null);
  const wild = canAct && wildId !== null && view.playable.includes(wildId) ? wildId : null;

  function choose(card: Card) {
    if (isWild(card)) setWildId(card.id === wild ? null : card.id);
    else {
      setWildId(null);
      play({ type: 'play', card: card.id, color: null });
    }
  }

  const isOver = view.allHands !== null;
  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  return (
    <div className="moja">
      <Players view={view} seat={seat} players={players} />

      <section aria-label="Table" className="moja-table">
        <button
          type="button"
          className="moja-draw"
          disabled={!canAct || view.hasDrawn}
          onClick={() => {
            setWildId(null);
            play({ type: 'draw' });
          }}
        >
          <span className="moja-card moja-back" aria-hidden="true">
            moja
          </span>
          <span>Draw a card</span>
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

      <p className="moja-news" aria-live="polite">
        {view.news ? describe(view.news, nameFor) : 'The cards are dealt.'}
      </p>

      <section aria-label="Your cards" className="moja-mine">
        <div className="moja-bar">
          <h2 role="status">{status}</h2>
          {canAct && <p>{hintFor(view)}</p>}
          {canAct && view.hasDrawn && (
            <button type="button" onClick={() => play({ type: 'keep' })}>
              Keep it
            </button>
          )}
        </div>
        {wild !== null && (
          <fieldset className="moja-choose">
            <legend>Choose a colour</legend>
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`moja-${color}`}
                onClick={() => {
                  setWildId(null);
                  play({ type: 'play', card: wild, color });
                }}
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
                disabled={!canAct || !view.playable.includes(card.id)}
                // While it isn't their turn, no card is singled out as one that can't be played.
                className={canAct && !view.playable.includes(card.id) ? 'moja-dim' : undefined}
                aria-pressed={isWild(card) ? card.id === wild : undefined}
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

/** Everyone in seat order, starting with this player. */
function Players({ view, seat, players }: { view: View; seat: number; players: string[] }) {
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
            </span>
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

function hintFor({ hasDrawn, playable }: View) {
  if (hasDrawn) return 'You can play the card you drew, or keep it.';
  return playable.length > 0 ? 'Play a card, or draw one.' : 'Nothing matches. Draw a card.';
}

function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  if (news.type === 'keep') return `${who} kept the card.`;
  if (news.type === 'draw') {
    return news.count > 0 ? `${who} drew a card.` : `${who} passed: no cards are left to draw.`;
  }
  const { card, color, missed } = news;
  const played = `${who} played ${nameOf(card)}${isWild(card) ? ` and chose ${color}` : ''}.`;
  if (!missed) return played;
  const victim = nameFor(missed.seat);
  const isMe = victim === 'You';
  const cards = missed.took === 1 ? '1 card' : `${missed.took} cards`;
  const took = missed.took > 0 ? ` ${isMe ? 'take' : 'takes'} ${cards} and` : '';
  return `${played} ${victim}${took} ${isMe ? 'miss your' : 'misses their'} turn.`;
}
