import {
  ABOUT,
  ACTIONS,
  cardOf,
  type District,
  districtsOf,
  isAction,
  nameOf,
  sizeOf,
  worthOf,
} from './cards.ts';
import { HAND_LIMIT, type Move, type Pile, type View } from './index.ts';
import { canBuild, isComplete, rentOf } from './piles.ts';

/** What a player has chosen so far for the card they are about to use. */
export interface Draft {
  card: number;
  /** How many Double rent cards go with it. */
  doubles: number;
  district: District | null;
  /** Their own place, for a Swap. */
  give: number | null;
}
export const newDraft = (card: number): Draft => ({ card, doubles: 0, district: null, give: null });

type Act = () => void;
export interface Button {
  label: string;
  onClick: Act;
  district?: District;
  isPressed?: boolean;
}

/** What a chosen card can be used on. Anything that gives an action lights up. */
export interface Aim {
  title: string;
  hint: string;
  buttons: Button[];
  bank?: Act;
  seat?: (seat: number) => Act | undefined;
  pile?: (seat: number, pile: Pile) => Act | undefined;
  /** For choosing one card out of a pile. */
  place?: (seat: number, pile: Pile, card: number) => Act | undefined;
}

interface Table {
  view: View;
  seat: number;
  players: string[];
  canPlay: boolean;
  send: (move: Move) => void;
  change: (draft: Draft) => void;
}

export function playOf(
  card: number,
  more: Partial<Omit<Move & { type: 'play' }, 'type' | 'card'>> = {},
): Move {
  return {
    type: 'play',
    card,
    district: null,
    target: null,
    take: null,
    give: null,
    pile: null,
    doubles: [],
    ...more,
  };
}

const othersIn = ({ view, seat }: Table) =>
  view.piles.flatMap((_, other) => (other === seat || view.left.includes(other) ? [] : [other]));

const progress = (piles: Pile[], district: District) => {
  const open = piles.find((pile) => pile.district === district && !isComplete(pile));
  return `${ABOUT[district].name} ${open?.cards.length ?? 0}/${sizeOf(district)}`;
};

export function aimFor(draft: Draft, table: Table): Aim {
  const { card } = draft;
  const { view, seat, canPlay, send } = table;
  const about = cardOf(card);
  const title = nameOf(card);
  const isPlace = about.type === 'place' || about.type === 'wild' || about.type === 'joker';
  const worth = worthOf(card);
  const bank = () => send({ type: 'bank', card });
  if (!canPlay) {
    return { title, hint: hintFor(card), buttons: [] };
  }
  if (isPlace) {
    const mine = view.piles[seat] ?? [];
    const place = (district: District) => () => send({ type: 'place', card, district });
    const options = districtsOf(card);
    return {
      title: options.length > 1 ? 'Choose a colour for it' : title,
      hint: hintFor(card),
      buttons: options.map((district) => ({
        label:
          options.length > 1 ? progress(mine, district) : `Place it in ${ABOUT[district].name}`,
        district,
        onClick: place(district),
      })),
      pile: (owner, { district }) =>
        owner === seat && options.includes(district) ? place(district) : undefined,
    };
  }
  const toBank: Button = { label: `Bank it as ${worth}`, onClick: bank };
  if (about.type === 'money') {
    return {
      title: `${worth} money`,
      hint: 'Money in your bank pays for what others charge you.',
      buttons: [{ ...toBank, label: 'Put it in the bank' }],
      bank,
    };
  }
  const aim = about.type === 'rent' ? rentAim(draft, table) : actionAim(draft, table);
  return { ...aim, buttons: [...aim.buttons, toBank], bank };
}

export const hintFor = (card: number) => {
  const about = cardOf(card);
  switch (about.type) {
    case 'money':
      return 'Money for your bank.';
    case 'place': {
      const { name, places, rents } = ABOUT[about.districts[0]];
      return `${name} is complete with ${places.length}. Rent: ${rents.join(', ')}.`;
    }
    case 'wild':
      return 'It counts as either colour. You can move it later in your turns.';
    case 'joker':
      return "It counts as any colour, next to a real one. It can't be used to pay.";
    case 'rent':
      return about.isForOne
        ? 'One player pays you rent for any colour you have.'
        : 'Everyone pays you rent for one of these colours.';
    case 'action':
      return ACTIONS[about.action].about;
  }
};

/** Players to choose from, or the only one there is. */
function playerButtons(
  table: Table,
  label: (name: string) => string,
  act: (seat: number) => Act,
): Pick<Aim, 'buttons' | 'seat'> {
  const others = othersIn(table);
  return {
    buttons: others.map((other) => ({
      label: label(table.players[other] ?? ''),
      onClick: act(other),
    })),
    seat: (other) => (others.includes(other) ? act(other) : undefined),
  };
}

function rentAim(draft: Draft, table: Table): Aim {
  const { view, seat, send, change } = table;
  const { card, district } = draft;
  const about = cardOf(card);
  const isForOne = about.type === 'rent' && about.isForOne;
  const doubles = view.hand.filter((one) => isAction(one, 'double')).slice(0, view.playsLeft - 1);
  const used = doubles.slice(0, draft.doubles);
  const best = new Map<District, number>();
  for (const pile of view.piles[seat] ?? []) {
    const rent = rentOf(pile) * 2 ** used.length;
    if (!districtsOf(card).includes(pile.district) || rent === 0) continue;
    best.set(pile.district, Math.max(rent, best.get(pile.district) ?? 0));
  }
  if (best.size === 0) {
    return { title: nameOf(card), hint: 'You have nothing to collect rent for yet.', buttons: [] };
  }
  const collect = (from: District, target: number | null) => () =>
    send(playOf(card, { district: from, target, doubles: used }));
  const doubling: Button[] = doubles.map((_, i) => ({
    label: i === 0 ? 'Double it' : 'Double it again',
    isPressed: i < used.length,
    onClick: () => change({ ...draft, doubles: i < used.length ? i : i + 1 }),
  }));
  const others = othersIn(table);
  if (isForOne && district && others.length > 1) {
    const rent = best.get(district);
    const chosen = playerButtons(
      table,
      (name) => `${name} pays ${rent}`,
      (other) => collect(district, other),
    );
    return {
      ...chosen,
      title: 'Choose who pays',
      hint: `${rent} for ${ABOUT[district].name}.`,
      buttons: [...chosen.buttons, ...doubling],
    };
  }
  const choose = (from: District) =>
    isForOne && others.length > 1
      ? () => change({ ...draft, district: from })
      : collect(from, isForOne ? (others[0] ?? null) : null);
  return {
    title: 'Collect rent for…',
    hint: hintFor(card),
    buttons: [
      ...[...best].map(([from, rent]) => ({
        label: `${ABOUT[from].name}: ${rent}`,
        district: from,
        onClick: choose(from),
      })),
      ...doubling,
    ],
    pile: (owner, pile) =>
      owner === seat && best.has(pile.district) && rentOf(pile) > 0
        ? choose(pile.district)
        : undefined,
  };
}

function actionAim(draft: Draft, table: Table): Aim {
  const { view, seat, send, change } = table;
  const { card, give } = draft;
  const about = cardOf(card);
  const base: Aim = { title: nameOf(card), hint: hintFor(card), buttons: [] };
  if (about.type !== 'action') return base;
  const use = (label: string): Aim => ({
    ...base,
    buttons: [{ label, onClick: () => send(playOf(card)) }],
  });
  const loose = view.piles.flatMap((piles, owner) =>
    piles.filter((pile) => !isComplete(pile)).map((pile) => ({ owner, pile })),
  );
  const areTheirs = loose.some(({ owner }) => owner !== seat);
  switch (about.action) {
    case 'fresh':
      return use('Draw 2 cards');
    case 'party':
      return use('Throw the party');
    case 'payUp':
      return {
        ...base,
        ...playerButtons(
          table,
          (name) => `${name} pays 5`,
          (target) => () => send(playOf(card, { target })),
        ),
        title: 'Choose who pays you 5',
      };
    case 'swipe':
      if (!areTheirs) return { ...base, hint: 'Nobody has a place you can take yet.' };
      return {
        ...base,
        title: 'Choose a place to take',
        place: (owner, pile, take) =>
          owner === seat || isComplete(pile) ? undefined : () => send(playOf(card, { take })),
      };
    case 'swap':
      if (!areTheirs || !loose.some(({ owner }) => owner === seat)) {
        return { ...base, hint: 'You both need a place outside a complete set.' };
      }
      if (give === null) {
        return {
          ...base,
          title: 'Choose one of your places to give',
          place: (owner, pile, chosen) =>
            owner !== seat || isComplete(pile)
              ? undefined
              : () => change({ ...draft, give: chosen }),
        };
      }
      return {
        ...base,
        title: `Choose what to get for ${nameOf(give)}`,
        place: (owner, pile, take) =>
          owner === seat || isComplete(pile) ? undefined : () => send(playOf(card, { take, give })),
      };
    case 'takeover': {
      const isTarget = (owner: number, pile: Pile) => owner !== seat && isComplete(pile);
      const areAny = view.piles.some((piles, owner) => piles.some((pile) => isTarget(owner, pile)));
      if (!areAny) return { ...base, hint: 'Nobody else has a complete set yet.' };
      return {
        ...base,
        title: 'Choose a complete set to take',
        pile: (owner, pile) =>
          isTarget(owner, pile) ? () => send(playOf(card, { pile: pile.id })) : undefined,
      };
    }
    case 'terrace':
    case 'tower': {
      const building = about.action;
      const fitting = (view.piles[seat] ?? []).filter((pile) => canBuild(pile, building));
      if (fitting.length === 0) {
        const what = building === 'tower' ? 'a complete set with a terrace' : 'a complete set';
        return { ...base, hint: `You need ${what} first, but not Transit or Essentials.` };
      }
      const build = (pile: Pile) => () => send(playOf(card, { pile: pile.id }));
      return {
        ...base,
        title: `Choose where to put the ${building}`,
        buttons: fitting.map((pile) => ({
          label: ABOUT[pile.district].name,
          district: pile.district,
          onClick: build(pile),
        })),
        pile: (owner, pile) =>
          owner === seat && canBuild(pile, building) ? build(pile) : undefined,
      };
    }
    default:
      return base;
  }
}

/** For a wild that is already on the table. */
export function moveAim(card: number, { view, seat, send }: Table): Aim {
  const mine = view.piles[seat] ?? [];
  const from = mine.find(({ cards }) => cards.includes(card))?.district;
  const options = districtsOf(card).filter((district) => district !== from);
  const moveTo = (district: District) => () => send({ type: 'move', card, district });
  return {
    title: 'Move this wild',
    hint: 'This is free, as often as you like.',
    buttons: options.map((district) => ({
      label: progress(mine, district),
      district,
      onClick: moveTo(district),
    })),
    pile: (owner, { district }) =>
      owner === seat && options.includes(district) ? moveTo(district) : undefined,
  };
}

export const extraCards = (hand: number[]) => Math.max(0, hand.length - HAND_LIMIT);
