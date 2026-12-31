import { type BoardProps, SPECTATOR } from '@vibey/engine';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { Banner, FlyingCard, seatInNews, useNews } from './Announcement.tsx';
import { Icon } from './art.tsx';
import { Bank } from './Bank.tsx';
import './board.css';
import { ResourceFace } from './CardFace.tsx';
import { CardDetails, HeldCards, Kind, TakeForm, Tip } from './CardPanel.tsx';
import { type Aim, DenyPanel, hintToAim, SpyPanel, spotsToAim } from './CustomCards.tsx';
import { CARDS } from './cardNames.ts';
import { CARD_COST, type Card } from './cards.ts';
import { DiceRoll } from './DiceRoll.tsx';
import { ALL_CARDS } from './deck.ts';
import { lastRoll, useRoll, useSounds } from './feedback.ts';
import { Island, type Site } from './Island.tsx';
import { COSTS, type Hand, type Move, type Piece, type View } from './index.ts';
import { LogLine, LogPanel } from './LogPanel.tsx';
import { MapView } from './MapView.tsx';
import { fillsTopLeft, RESOURCES } from './map.ts';
import { choiceFor } from './merchant.ts';
import { PlayerCards } from './PlayerCards.tsx';
import { DiscardForm, type KnightPiece, PieceChoice, VictimChoice } from './RobberPanel.tsx';
import type { Target } from './robber.ts';
import { flip, NO_TERMS, Offers, ownedBy, TradeRow } from './TradePanel.tsx';
import { GOODS, type Good, type Goods, MOST_OFFERS, type SeenOffer, type Terms } from './trade.ts';
import { ordinal, VotePanel } from './VotePanel.tsx';

type Props = BoardProps<View, Move>;
const BUILDABLE: Piece[] = ['road', 'settlement', 'city'];

export function Board(props: Props) {
  const { seat, players, pictures, showLog, play, playSound } = props;
  const { view, status, rolling } = useRoll(props.view, props.status);
  const canAct = props.canAct && !rolling;
  useSounds(view.log, seat, rolling !== null, playSound);
  const news = useNews(view.log);
  /** Only what happens from now on is worth an animation. */
  const [firstId] = useState(view.log.at(-1)?.id ?? 0);
  const [chosen, setChosen] = useState<Piece | null>(null);
  /** Clicked once on the map. The second click builds it. */
  const [pickedSite, setSite] = useState<Site | null>(null);
  /** The trade being put together, from this player's side. Null while not trading. */
  const [drafted, setDraft] = useState<Terms | null>(null);
  /** The offer it suggests a change to. */
  const [countering, setCountering] = useState<number | null>(null);
  const [openCard, setOpenCard] = useState<Card | null>(null);
  /** The hex chosen for the robber, while deciding whom to rob there. */
  const [target, setTarget] = useState<Target | null>(null);
  /** What a knight moves, when there is a choice. */
  const [knightMoves, setKnightMoves] = useState<KnightPiece | null>(null);
  /** A development card that is waiting for a place on the island. */
  const [aimed, setAim] = useState<Aim | null>(null);
  /** The starting road this player is moving. */
  const [lifted, setLifted] = useState<number | null>(null);
  const [turn, setTurn] = useState(view.turn);
  const { phase, spots, offers, targets, merchantSpots, rogueSpots, log } = view;
  const owed = phase.name === 'discarding' ? (phase.owed[seat] ?? 0) : 0;
  // Others can act too, to answer offers or discard. `canAct` is also false for a moment while a
  // move is being sent, so what is shown depends on whose turn it is instead.
  const isMyTurn = seat === view.turn;
  const isBuilding = isMyTurn && phase.name === 'building';
  const isCountering = !isMyTurn && offers.some(({ id }) => id === countering);
  const owned = ownedBy(view, seat);
  // Cards can leave this player's hand while they put a trade together.
  const draft = (isBuilding || isCountering) && drafted ? limitTo(drafted, owned) : null;

  // While placing or using road building there is only one thing to build, so it is chosen already.
  const placing =
    phase.name === 'roads' || (phase.name === 'placing' && phase.settlement !== null)
      ? 'road'
      : phase.name === 'placing'
        ? 'settlement'
        : null;
  /** Only while the card could still be played. */
  const aim = isMyTurn && !view.played && (isBuilding || phase.name === 'rolling') ? aimed : null;
  const piece = placing ?? (isBuilding ? chosen : null);
  const canPlace = canAct && isMyTurn && piece !== null && spots[piece].length > 0;

  /** Without a chosen piece, anything that can be built can be clicked on the map. */
  const canClickMap = canAct && isBuilding && !chosen && !aim;
  const site =
    canClickMap && pickedSite && spots[pickedSite.piece].includes(pickedSite.place)
      ? pickedSite
      : null;

  function build({ piece, place }: Site) {
    setChosen(null);
    setSite(null);
    play(piece === 'road' ? { type: 'road', edge: place } : { type: piece, corner: place });
  }
  function clickSite(next: Site) {
    if (site?.piece === next.piece && site.place === next.place) build(next);
    else setSite(next);
  }
  /** Only one thing is open at a time. */
  function open(next: { piece?: Piece; trade?: boolean; card?: Card }) {
    setChosen(next.piece && next.piece !== chosen ? next.piece : null);
    setSite(null);
    setDraft(next.trade && !draft ? NO_TERMS : null);
    setCountering(null);
    setAim(null);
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
    setLifted(null);
    open({});
  }
  // Time can also run out while choosing what to do with the robber.
  if (phase.name !== 'robbing' && (target || knightMoves)) {
    setTarget(null);
    setKnightMoves(null);
  }

  function giveCard(good: Good) {
    const { give, get } = draft ?? NO_TERMS;
    if (!draft) open({ trade: true });
    setDraft({ give: { ...give, [good]: (give[good] ?? 0) + 1 }, get });
  }
  function counter(offer: SeenOffer) {
    open({});
    if (offer.id === countering) return;
    setCountering(offer.id);
    setDraft(flip(offer));
  }
  /** For the cards in this player's hand, which can be given away while trading. */
  const giving = (good: Good) => {
    const left = owned[good] - (draft?.give[good] ?? 0);
    const canGive = (isBuilding || isCountering) && left > 0 && !draft?.get[good];
    return { left, button: canGive && <GiveButton good={good} onGive={giveCard} /> };
  };

  const choices = choiceFor(view, seat);
  const isRobbing = canAct && isMyTurn && phase.name === 'robbing';
  const movable = (
    [
      ['robber', targets],
      ['merchant', merchantSpots],
      ['rogue', rogueSpots],
    ] as const
  ).flatMap(([name, places]) => (places.length > 0 ? [name] : []));
  /** The piece to move. Null until a knight's player has chosen, if there is a choice. */
  const moving = movable.length > 1 ? knightMoves : (movable[0] ?? 'robber');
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

  function takeAim(place: number) {
    if (!aim) return;
    if (aim.card === 'surveyor' && aim.first === null) {
      setAim({ card: 'surveyor', first: place });
      return;
    }
    setAim(null);
    if (aim.card === 'demolish') play({ type: 'play', ...aim, place });
    else if (aim.card === 'festival') play({ type: 'play', card: aim.card, hex: place });
    else play({ type: 'play', card: aim.card, hexes: [aim.first as number, place] });
  }

  const nameOf = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  const latest = log.at(-1);
  const roll = lastRoll(log);
  const freshRoll = roll && roll.id > firstId ? roll : null;

  /** Whether they could still choose the other road instead. */
  const isLifting = lifted !== null && view.roadMoves.length > 1;
  /** What can be clicked on the map now, and what that does. */
  function mapActions(): Pick<ComponentProps<typeof Island>, 'spots' | 'onPick'> {
    if (isRobbing && !target && moving === 'robber') {
      return {
        spots: { piece: 'robber', places: targets.map(({ hex }) => hex) },
        onPick: pickHex,
      };
    }
    if (phase.name === 'moving' && canAct && isMyTurn) {
      const road = view.roadMoves.find(({ from }) => from === lifted);
      if (!road) {
        return {
          spots: {
            piece: 'road',
            places: view.roadMoves.map(({ from }) => from),
            verb: 'Move the road',
          },
          onPick: setLifted,
        };
      }
      return {
        spots: {
          piece: 'road',
          places: [road.from, ...road.to],
          verb: 'Put the road',
          first: road.from,
        },
        onPick: (to) => play({ type: 'moveRoad', from: road.from, to }),
      };
    }
    if (aim && canAct) return { spots: spotsToAim(aim, view), onPick: takeAim };
    if (isRobbing && (moving === 'merchant' || moving === 'rogue')) {
      return {
        spots: { piece: moving, places: moving === 'merchant' ? merchantSpots : rogueSpots },
        onPick: (hex) => {
          setKnightMoves(null);
          play({ type: moving, hex });
        },
      };
    }
    return {
      spots: canPlace ? { piece, places: spots[piece] } : null,
      onPick: (place) => piece && build({ piece, place }),
    };
  }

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
    if (phase.name === 'denying' && seat !== SPECTATOR && !isMyTurn) {
      return <DenyPanel view={view} seat={seat} canAct={canAct} play={play} nameOf={nameOf} />;
    }
    if (phase.name === 'spying' && isMyTurn) {
      return (
        <SpyPanel view={view} name={players[phase.victim] ?? ''} canAct={canAct} play={play} />
      );
    }
    if (isRobbing && !moving) return <PieceChoice pieces={movable} onChoose={setKnightMoves} />;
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
    if (openCard && view.held.some(({ card }) => card === openCard)) {
      return (
        <CardDetails
          key={openCard}
          card={openCard}
          view={view}
          seat={seat}
          players={players}
          canAct={canAct}
          play={play}
          onAim={setAim}
          onClose={() => setOpenCard(null)}
        />
      );
    }
    return null;
  }

  const hint =
    phase.name === 'voting'
      ? 'Everyone votes on the map first.'
      : isMyTurn && canAct && !target
        ? aim
          ? hintToAim(aim)
          : hintFor(view, piece, moving, site, lifted)
        : null;
  return (
    <div className="sfb">
      {(news?.type === 'robber' || news?.type === 'rogue') && (
        <FlyingCard key={news.id} news={news} />
      )}
      {showLog && <LogPanel log={log} chat={props.chat} nameOf={nameOf} />}
      <div className={fillsTopLeft(view.hexes) ? 'sfb-sea sfb-strip' : 'sfb-sea'}>
        <MapView onMiss={() => setSite(null)}>
          <Island
            view={view}
            freshRoll={freshRoll}
            {...mapActions()}
            quick={canClickMap ? { seat, places: spots, picked: site, onPick: clickSite } : null}
          />
        </MapView>
        <Banner news={news} nameOf={nameOf} />
        {rolling && <DiceRoll key={rolling.id} dice={rolling.dice} />}
        <div className={isMyTurn ? 'sfb-status sfb-mine' : 'sfb-status'}>
          <h2 role="status">{status}</h2>
          {view.roll && <Dice dice={view.roll.dice} />}
          {hint && <p>{hint}</p>}
          {!showLog && latest && (
            <p className="sfb-latest">
              <LogLine entry={latest} nameOf={nameOf} />
            </p>
          )}
        </div>
        {panel()}
      </div>
      <Offers
        view={view}
        seat={seat}
        players={players}
        pictures={pictures}
        canAct={canAct}
        play={play}
        countering={isCountering ? countering : null}
        onCounter={counter}
      />
      {draft && (
        <TradeRow
          view={view}
          seat={seat}
          terms={draft}
          canAct={canAct}
          onChange={setDraft}
          onClose={() => open({})}
          {...(isCountering
            ? {
                onSuggest: () =>
                  send({
                    type: 'reply',
                    offer: countering as number,
                    reply: { type: 'counter', terms: flip(draft) },
                  }),
              }
            : {
                // It stays open, because players often want to make several offers.
                onOffer:
                  offers.length < MOST_OFFERS
                    ? () => {
                        setDraft(NO_TERMS);
                        play({ type: 'offer', terms: draft });
                      }
                    : undefined,
                onBank: () => {
                  setDraft(NO_TERMS);
                  play({ type: 'trade', terms: draft });
                },
              })}
        />
      )}
      <div className="sfb-side-bar">
        <PlayerCards
          view={view}
          seat={seat}
          players={players}
          pictures={pictures}
          freshRoll={freshRoll}
          lit={seatInNews(news)}
          onBlock={
            seat !== SPECTATOR && canAct
              ? (other, isBlocked) => play({ type: 'block', seat: other, isBlocked })
              : undefined
          }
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
                const { left, button } = giving(resource);
                return (
                  <li
                    key={gain ? `${resource} ${freshRoll?.id}` : resource}
                    className={left === 0 ? 'sfb-none' : undefined}
                    data-gain={gain ? `+${gain}` : undefined}
                  >
                    <Kind count={left} name={resource}>
                      <ResourceFace resource={resource} />
                    </Kind>
                    {button}
                  </li>
                );
              })}
              {view.rules?.catchUp && (
                <li className={giving('token').left > 0 ? undefined : 'sfb-none'}>
                  <Kind count={giving('token').left} name="tokens">
                    <ResourceFace resource="token" />
                  </Kind>
                  {giving('token').button}
                </li>
              )}
            </ul>
          </section>
          <HeldCards view={view} open={openCard} onOpen={(card) => open({ card })} />
          {phase.name === 'voting' ? (
            <VotePanel
              phase={phase}
              seat={seat}
              order={view.order ?? []}
              canAct={canAct}
              play={play}
            />
          ) : (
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
                <Tip text={aboutDeck(view)}>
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
                  aria-pressed={isBuilding && draft !== null}
                  disabled={!canAct || !isBuilding}
                  onClick={() => open({ trade: true })}
                >
                  Trade
                </button>
                {isMyTurn && phase.name === 'rolling' && !aim && (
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
                {isRobbing && movable.length > 1 && moving && (
                  <button
                    type="button"
                    className="sfb-main"
                    onClick={() => {
                      setTarget(null);
                      // With only two there is nothing more to choose.
                      const others = movable.filter((other) => other !== moving);
                      setKnightMoves(others.length === 1 ? (others[0] ?? null) : null);
                    }}
                  >
                    {movable.length > 2
                      ? 'Move something else'
                      : `Move the ${NAMES[movable.find((other) => other !== moving) ?? 'robber']} instead`}
                  </button>
                )}
                {aim && (
                  <button type="button" className="sfb-main" onClick={() => setAim(null)}>
                    Don't play it
                  </button>
                )}
                {isMyTurn && phase.name === 'moving' && (
                  <button
                    type="button"
                    className="sfb-main"
                    disabled={!canAct}
                    onClick={() => (isLifting ? setLifted(null) : send({ type: 'keep' }))}
                  >
                    {isLifting ? 'Another road' : 'Keep my roads'}
                  </button>
                )}
                {isMyTurn && phase.name === 'building' && !aim && (
                  <button
                    type="button"
                    className="sfb-main"
                    disabled={!canAct}
                    onClick={() => send({ type: 'end' })}
                  >
                    End turn
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

const NAMES: Record<KnightPiece, string> = {
  robber: 'robber',
  merchant: 'Merchant',
  rogue: 'Rogue',
};

/** What someone could get when they buy a development card. */
function aboutDeck({ deckCounts }: View) {
  if (!deckCounts) return 'A random card from the deck.';
  const kinds = ALL_CARDS.filter((card) => deckCounts[card] > 0);
  const list = kinds.map((card) => `${CARDS[card].name} ${deckCounts[card]}`).join(', ');
  return `A random card. The deck started with: ${list}.`;
}

/** Never more of anything than this player has. */
function limitTo({ give, get }: Terms, owned: Goods): Terms {
  const kept = GOODS.map((good) => [good, Math.min(give[good] ?? 0, owned[good] ?? 0)]);
  return { give: Object.fromEntries(kept), get };
}

function GiveButton({ good, onGive }: { good: Good; onGive: (good: Good) => void }) {
  return (
    <button
      type="button"
      className="sfb-give"
      aria-label={`Give 1 ${good}`}
      onClick={() => onGive(good)}
    />
  );
}

function hintFor(
  { phase, rules, order = [], turn }: View,
  piece: Piece | null,
  moving: KnightPiece | null,
  site: Site | null,
  lifted: number | null,
) {
  switch (phase.name) {
    case 'voting':
      return null;
    case 'moving':
      return lifted === null
        ? 'You may move one of your roads to another side of its settlement.'
        : 'Choose where the road goes.';
    case 'rolling':
      return 'Roll to start your turn.';
    case 'robbing':
      if (!moving) return 'Choose what your knight moves.';
      if (moving !== 'robber') return `Move the ${NAMES[moving]} to another hex.`;
      return rules?.protectTrailing
        ? 'Move the robber and steal a card. Hexes of players with 2 points or fewer are protected.'
        : 'Move the robber to another hex, and steal a card there.';
    case 'denying':
      return `Someone may deny your ${CARDS[phase.move.card].name}.`;
    case 'discarding':
    case 'choosing':
    case 'spying':
      return null;
    case 'roads':
      return phase.left === 2 ? 'Place 2 free roads.' : 'Place 1 more free road.';
    case 'building':
      if (site)
        return `Click the ✓ to build this ${site.piece} for ${wordsFor(COSTS[site.piece])}.`;
      return piece ? `Choose where to build your ${piece}.` : 'Build, trade, or end your turn.';
    case 'placing':
      if (phase.settlement !== null) return 'Now place a road beside it.';
      return phase.round === 1
        ? `You are ${ordinal(order.indexOf(turn))}. Place your first settlement.`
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

const wordsFor = (cost: Partial<Hand>) =>
  RESOURCES.flatMap((r) => (cost[r] ? [`${cost[r]} ${r}`] : [])).join(', ');

function Cost({ cost }: { cost: Partial<Hand> }) {
  const icons = RESOURCES.flatMap((resource) =>
    Array.from({ length: cost[resource] ?? 0 }, (_, i) => ({ resource, key: resource + i })),
  );
  return (
    <span className="sfb-cost">
      <span className="sfb-words">costs {wordsFor(cost)}</span>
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
