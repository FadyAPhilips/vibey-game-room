import type { Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import type { Aim } from './aim.ts';
import { CardFace, CardsIcon, CoinIcon, colorsOf, DistrictIcon } from './art.tsx';
import { ABOUT, nameOf, sizeOf, totalOf, worthOf } from './cards.ts';
import type { Pile, View } from './index.ts';
import { buildingsOn, completeIn, isComplete, rentOf } from './piles.ts';

export interface Looking {
  seat: number;
  pile: number;
}

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** How many of the sets it takes someone has. */
function Goal({ count, goal }: { count: number; goal: number }) {
  return (
    <span className="dibs-goal" role="img" aria-label={`${count} of ${goal} sets`}>
      {Array.from({ length: goal }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
        <i key={i} className={i < count ? 'dibs-on' : undefined} />
      ))}
    </span>
  );
}

const describePile = (pile: Pile) =>
  `${ABOUT[pile.district].name}, ${pile.cards.length} of ${sizeOf(pile.district)}, rent ${rentOf(pile)}`;

export function Opponent({
  view,
  player,
  name,
  picture,
  aim,
  note,
  onLook,
}: {
  view: View;
  player: number;
  name: string;
  picture: Picture | undefined;
  aim: Aim | null;
  note: string;
  /** For seeing the cards of a pile, or choosing one of them. */
  onLook: (looking: Looking) => void;
}) {
  const piles = view.piles[player] ?? [];
  const onSeat = aim?.seat?.(player);
  const canAim = aim?.pile !== undefined || aim?.place !== undefined;
  const isTurn = !view.won && view.turn === player;
  return (
    <section
      aria-label={name}
      className={classes('dibs-other', isTurn && 'dibs-turn', onSeat && 'dibs-aim')}
      data-spot={`hand-${player} side-${player}`}
    >
      <div className="dibs-who">
        <Avatar picture={picture ?? 'sheep'} className="dibs-avatar" />
        <div>
          <strong>{name}</strong>
          <small>
            <span title="Cards in hand">
              <CardsIcon /> {view.counts[player]}
              <span className="dibs-words"> cards</span>
            </span>
            <span title="In the bank">
              <CoinIcon /> {totalOf(view.banks[player] ?? [])}
              <span className="dibs-words"> in the bank</span>
            </span>
          </small>
        </div>
        <Goal count={completeIn(piles).length} goal={view.goal} />
      </div>
      <div className="dibs-chips">
        {piles.map((pile) => {
          const { id, district, cards } = pile;
          const places = cards.map((card) => aim?.place?.(player, pile, card));
          const canTake = places.some(Boolean);
          const act =
            aim?.pile?.(player, pile) ?? (canTake && cards.length === 1 ? places[0] : undefined);
          return (
            <button
              key={id}
              type="button"
              className={classes(
                'dibs-chip',
                isComplete(pile) && 'dibs-done',
                canAim && (act || canTake ? 'dibs-aim' : 'dibs-dim'),
              )}
              style={colorsOf(district)}
              aria-label={describePile(pile)}
              title={describePile(pile)}
              onClick={act ?? (() => onLook({ seat: player, pile: id }))}
            >
              <DistrictIcon district={district} />
              <span className="dibs-dots">
                {Array.from({ length: sizeOf(district) }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: they are all alike
                  <i key={i} className={i < cards.length ? 'dibs-on' : undefined} />
                ))}
              </span>
              {buildingsOn(pile).length > 0 && (
                <b className="dibs-built">+{buildingsOn(pile).length === 2 ? 7 : 3}</b>
              )}
            </button>
          );
        })}
      </div>
      {note && <span className="dibs-note">{note}</span>}
      {onSeat && (
        <button
          type="button"
          className="dibs-cover"
          aria-label={`Choose ${name}`}
          onClick={onSeat}
        />
      )}
    </section>
  );
}

/** The player's own bank and places. */
export function MySide({
  view,
  seat,
  aim,
  chosen,
  onCard,
}: {
  view: View;
  seat: number;
  aim: Aim | null;
  chosen: number[];
  /** What clicking a card on the table does, if anything. */
  onCard: (card: number, pile: Pile | null) => (() => void) | undefined;
}) {
  const bank = [...(view.banks[seat] ?? [])].sort((a, b) => worthOf(a) - worthOf(b));
  const piles = view.piles[seat] ?? [];
  const button = (card: number, pile: Pile | null, act: (() => void) | undefined) => (
    <button
      type="button"
      aria-label={`${nameOf(card)}${pile ? ` in ${ABOUT[pile.district].name}` : ' in the bank'}`}
      aria-pressed={chosen.includes(card)}
      className={classes('dibs-slot', chosen.includes(card) && 'dibs-picked')}
      disabled={!act}
      onClick={act}
    >
      <CardFace card={card} count={pile?.cards.length} />
    </button>
  );
  return (
    <section aria-label="Your side" className="dibs-mine" data-spot={`side-${seat}`}>
      <div className={classes('dibs-bank', aim?.bank && 'dibs-aim')}>
        {bank.length === 0 && <span className="dibs-empty">Bank</span>}
        <ul>
          {bank.map((card) => (
            <li key={card}>{button(card, null, aim?.bank ?? onCard(card, null))}</li>
          ))}
        </ul>
        <span className="dibs-tag">Bank {totalOf(bank)}</span>
        {aim?.bank && bank.length === 0 && (
          <button
            type="button"
            className="dibs-cover"
            aria-label="Put it in your bank"
            onClick={aim.bank}
          />
        )}
      </div>
      <div className="dibs-piles">
        {piles.length === 0 && <span className="dibs-empty">Your places go here</span>}
        {piles.map((pile) => {
          const act = aim?.pile?.(seat, pile);
          const canChoose = pile.cards.some((card) => aim?.place?.(seat, pile, card));
          const isDone = isComplete(pile);
          return (
            <section
              key={pile.id}
              aria-label={describePile(pile)}
              className={classes(
                'dibs-pile',
                isDone && 'dibs-done',
                (act || canChoose) && 'dibs-aim',
              )}
            >
              <ul>
                {[...pile.cards, ...buildingsOn(pile)].map((card) => (
                  <li key={card}>
                    {button(
                      card,
                      pile,
                      act ?? aim?.place?.(seat, pile, card) ?? onCard(card, pile),
                    )}
                  </li>
                ))}
              </ul>
              <span className="dibs-tag" style={colorsOf(pile.district)}>
                {isDone && '✓ '}Rent {rentOf(pile)}
              </span>
            </section>
          );
        })}
      </div>
      <Goal count={completeIn(piles).length} goal={view.goal} />
    </section>
  );
}
