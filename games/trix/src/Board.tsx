import { Avatar } from '@vibey/avatars/ui';
import { type BoardProps, SPECTATOR } from '@vibey/engine';
import { type ReactNode, useEffect, useState } from 'react';
import './board.css';
import { CardFace } from './CardFace.tsx';
import { ContractPicker } from './ContractPicker.tsx';
import { nameOf, sorted, suitOf } from './cards.ts';
import { ABOUT, namesOf } from './contracts.ts';
import { KINGDOMS, type Move, type News, type View } from './index.ts';
import { ScoreSheet, signed } from './ScoreSheet.tsx';
import { useSounds } from './sounds.ts';
import { Columns, nearestTo, sideOf, Trick } from './Table.tsx';

const PLACES = ['First', 'Second', 'Third', 'Last'];
const NEWS_SHOWN = 3;
/** Long enough to see how a deal ended before the scores cover the cards. */
const LAST_LOOK_MS = 1800;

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
  const [showsScores, setShowsScores] = useState(false);
  const { contracts, dealOver, isOver, owner } = view;
  const isDealOver = dealOver !== null;
  const [hasSeenEnd, setHasSeenEnd] = useState(isDealOver);
  useEffect(() => {
    if (!isDealOver) {
      setHasSeenEnd(false);
      return;
    }
    const timer = setTimeout(() => setHasSeenEnd(true), LAST_LOOK_MS);
    return () => clearTimeout(timer);
  }, [isDealOver]);
  const isBreak = dealOver !== null && !isOver;
  const isPlaying = !dealOver && !isOver;
  const isMyTurn = canAct && isPlaying && view.turn === seat;
  const isReady = dealOver?.ready.includes(seat) ?? false;
  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  const waitingFor = players.flatMap((name, player) =>
    dealOver?.ready.includes(player) || player === seat ? [] : [name],
  );
  const isWatching = seat === SPECTATOR;
  const nearest = nearestTo(seat);
  // From the bottom, in turn order.
  const others = [1, 2, 3].map((steps) => (nearest + steps) % players.length);

  return (
    <div className={view.choices.length > 0 ? 'trix trix-owning' : 'trix'}>
      <p className={contracts.length > 1 ? 'trix-about trix-several' : 'trix-about'}>
        <strong>
          Kingdom {view.kingdom + 1} of {KINGDOMS}
          <span className="trix-whose"> · {owner === seat ? 'Yours' : `${players[owner]}'s`}</span>
        </strong>
        {contracts.map((contract) => (
          <span key={contract}>
            <strong>{ABOUT[contract].name}</strong>
            <span className="trix-rule">{ABOUT[contract].about}</span>
          </span>
        ))}
      </p>
      <div className="trix-room">
        {others.map((player) => (
          <Player
            key={player}
            view={view}
            player={player}
            name={players[player] ?? ''}
            side={sideOf(player, seat, players.length) ?? 'top'}
            avatar={<Avatar picture={pictures[player] ?? 'sheep'} className="trix-avatar" />}
          />
        ))}
        <section aria-label="Table" className="trix-table">
          {(isDealOver && hasSeenEnd) || showsScores ? (
            <ScoreSheet deals={view.deals} totals={view.totals} seat={seat} players={players} />
          ) : (
            <>
              {contracts.length === 0 && (
                <p className="trix-choosing">
                  {owner === seat
                    ? 'Choose what to play below.'
                    : `${players[owner]} is choosing a contract.`}
                </p>
              )}
              {contracts.includes('trix') && <Columns view={view} />}
              {contracts.length > 0 && !contracts.includes('trix') && (
                <Trick view={view} seat={seat} players={players} />
              )}
            </>
          )}
        </section>
      </div>
      <ul aria-label="Latest moves" className="trix-news" aria-live="polite">
        {view.news.slice(-NEWS_SHOWN).map((news) => (
          <li key={news.id}>{describe(news, nameFor)}</li>
        ))}
      </ul>

      <section
        aria-label={isWatching ? players[nearest] : 'Your cards'}
        className={
          isMyTurn || (isWatching && isPlaying && view.turn === nearest)
            ? 'trix-mine trix-turn'
            : 'trix-mine'
        }
      >
        <div className="trix-bar">
          <Avatar picture={pictures[nearest] ?? 'sheep'} className="trix-avatar" />
          {isWatching && (
            <strong>
              {players[nearest]}
              {owner === nearest && <Crown />} <small>{cardCount(view.counts[nearest] ?? 0)}</small>
            </strong>
          )}
          <div>
            <h2 role="status">{isBreak ? 'Deal over' : status}</h2>
            {!isWatching && (
              <p>
                {isMyTurn && hintFor(view)}
                {isBreak && isReady && `Waiting for ${waitingFor.join(', ')}.`}
                {isBreak && !isReady && 'The next deal starts by itself when time runs out.'}
              </p>
            )}
          </div>
          <Score view={view} player={nearest} />
          {!dealOver && (
            <button
              type="button"
              className="trix-scores"
              aria-pressed={showsScores}
              onClick={() => setShowsScores(!showsScores)}
            >
              Scores
            </button>
          )}
          {isBreak && !isReady && !isWatching && (
            <button type="button" disabled={!canAct} onClick={() => play({ type: 'ready' })}>
              Next deal
            </button>
          )}
        </div>
        {view.choices.length > 0 && (
          <ContractPicker
            choices={view.choices}
            disabled={!canAct}
            onAnnounce={(chosen) => play({ type: 'announce', contracts: chosen })}
          />
        )}
        <ul className="trix-hand" hidden={dealOver !== null || isWatching}>
          {sorted(view.hand).map((card) => {
            const canPlay = isMyTurn && view.playable.includes(card);
            return (
              <li key={card}>
                <button
                  type="button"
                  disabled={!canPlay}
                  className={isMyTurn && contracts.length > 0 && !canPlay ? 'trix-dim' : undefined}
                  onClick={() => {
                    setShowsScores(false);
                    play({ type: 'play', card });
                  }}
                >
                  <CardFace card={card} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Player({
  view,
  player,
  name,
  side,
  avatar,
}: {
  view: View;
  player: number;
  name: string;
  side: string;
  avatar: ReactNode;
}) {
  const count = view.counts[player] ?? 0;
  const place = view.finished.indexOf(player);
  const isTurn = !view.dealOver && view.turn === player;
  return (
    <section
      aria-label={name}
      className={`trix-player trix-at-${side}${isTurn ? ' trix-turn' : ''}`}
    >
      {avatar}
      <strong>
        {name}
        {view.owner === player && <Crown />}
      </strong>
      <span className="trix-count">
        {place >= 0 && !view.dealOver ? PLACES[place] : cardCount(count)}
      </span>
      <Score view={view} player={player} />
    </section>
  );
}

const cardCount = (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`;

function Crown() {
  return (
    <span className="trix-owner" role="img" aria-label="Owns this kingdom">
      ♛
    </span>
  );
}

/** Everything from earlier deals, with this one beside it. */
function Score({ view, player }: { view: View; player: number }) {
  const now = view.points[player] ?? 0;
  return (
    <span className="trix-score">
      <strong>{signed(view.totals[player] ?? 0)}</strong>
      {!view.dealOver && now !== 0 && (
        <small className={now < 0 ? 'trix-minus' : undefined}>{signed(now)} now</small>
      )}
    </span>
  );
}

function hintFor({ contracts, trick, playable }: View) {
  if (contracts.length === 0) return 'Look at your cards, then choose.';
  if (contracts.includes('trix')) return 'Play a jack, or a card that fits on the table.';
  const [led] = trick;
  if (!led) return 'Lead any card.';
  const suit = suitOf(led.card);
  if (playable.some((card) => suitOf(card) === suit)) return `Follow ${suit}.`;
  return `You have no ${suit}, so play anything.`;
}

function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  switch (news.type) {
    case 'deal':
      return `The cards are dealt for kingdom ${news.kingdom + 1}.`;
    case 'announce':
      return `${who} announced ${namesOf(news.contracts)}.`;
    case 'play':
      return `${who} played the ${nameOf(news.card)}.`;
    case 'pass':
      return `${who} passed.`;
    case 'trick':
      return `${who} won the trick${news.points === 0 ? '' : `: ${signed(news.points)}`}.`;
    case 'out':
      return `${who} finished: ${signed(news.points)}.`;
    case 'timeout':
      return `${who} ran out of time.`;
  }
}
