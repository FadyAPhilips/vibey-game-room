import { IllegalMove, type Random } from '@vibey/engine';
import type { CardPlay, HeldCard } from './cards.ts';
import type { Dice } from './dice.ts';
import { exploredHexes } from './fog.ts';
import type { Building, Hand, State, Step } from './index.ts';
import { addToLog } from './log.ts';
import { type Hex, layOut, RESOURCES, type Resource } from './map.ts';
import { startChoosing } from './merchant.ts';
import { cardsOf, countCards } from './robber.ts';
import { isBlocked, produce, roll, rollAlone } from './roll.ts';
import { piecesLeft } from './stock.ts';

/** What our own cards can be used on now, for the player whose turn it is. */
export interface CardTargets {
  /** Edges and corners, for the Demolitionist. */
  roads: number[];
  cities: number[];
  /** Hexes. */
  festival: number[];
  surveyor: number[];
  /** Seats. */
  thief: number[];
  spy: number[];
  masquerade: number[];
  tax: number[];
}

/** Roads of others with a free end, so that removing one never cuts a line in two. */
function endRoads({ hexes, roads, buildings, turn }: State): number[] {
  const { corners, edges } = layOut(hexes);
  return edges.flatMap(({ ends }, edge) => {
    const owner = roads[edge];
    if (owner === null || owner === undefined || owner === turn) return [];
    const isFree = (end: number) =>
      buildings[end]?.seat !== owner &&
      !corners[end]?.edges.some((other) => other !== edge && roads[other] === owner);
    return ends.some(isFree) ? [edge] : [];
  });
}

export function cardTargets(state: State): CardTargets {
  const { hexes, buildings, hands, turn, cards, rules } = state;
  const { corners } = layOut(hexes);
  const explored = rules?.fog ? exploredHexes(state) : null;
  const others = [...hands.keys()].filter((seat) => seat !== turn);
  const countOf = (seat: number) => countCards(hands[seat] as Hand);
  const hasBuilding = (hex: number) =>
    corners.some((corner, i) => buildings[i] && corner.hexes.includes(hex));
  return {
    roads: endRoads(state),
    // The owner needs a settlement to put in its place.
    cities: buildings.flatMap((building, corner) =>
      building?.isCity && building.seat !== turn && piecesLeft(state, building.seat).settlement > 0
        ? [corner]
        : [],
    ),
    festival: hexes.flatMap(({ terrain }, hex) =>
      terrain !== 'desert' && !isBlocked(state, hex) && hasBuilding(hex) ? [hex] : [],
    ),
    surveyor: hexes.flatMap(({ token }, hex) =>
      token && (!explored || explored.has(hex)) ? [hex] : [],
    ),
    thief: others.filter((seat) => (cards?.held[seat]?.length ?? 0) > 0),
    spy: others.filter((seat) => countOf(seat) > 0),
    masquerade: others.filter((seat) => countOf(seat) + countOf(turn) > 0),
    tax: others.filter((seat) => countOf(seat) > countOf(turn)),
  };
}

function giveRandomCard(state: State, from: number, to: number, random: Random): Resource {
  const theirs = state.hands[from] as Hand;
  const cards = cardsOf(theirs);
  const resource = cards[random.int(cards.length)] as Resource;
  theirs[resource]--;
  (state.hands[to] as Hand)[resource]++;
  return resource;
}

/** Applies one of our own cards. The card has left the player's hand, and `next` is their phase. */
export function playCustomCard(state: State, move: CardPlay, next: Step, random: Random) {
  const { turn: seat } = state;
  const targets = cardTargets(state);
  const requireTarget = (options: number[], target: number, problem: string) => {
    if (!options.includes(target)) throw new IllegalMove(problem);
  };
  switch (move.card) {
    case 'personal': {
      if (next !== 'building') throw new IllegalMove('Roll the dice for your turn first.');
      addToLog(state, { type: 'play', seat, card: move.card, gained: null });
      let dice: Dice;
      do dice = [random.int(6) + 1, random.int(6) + 1];
      while (dice[0] + dice[1] === 7);
      rollAlone(state, dice);
      break;
    }
    case 'loaded': {
      const { total } = move;
      if (next !== 'rolling') throw new IllegalMove('You can only play this before you roll.');
      if (!Number.isInteger(total) || total < 2 || total > 12 || total === 7) {
        throw new IllegalMove('Choose a number from 2 to 12, but not 7.');
      }
      addToLog(state, { type: 'play', seat, card: move.card, gained: null });
      roll(state, [Math.ceil(total / 2), Math.floor(total / 2)], random, 'loaded');
      break;
    }
    case 'thief': {
      const { victim } = move;
      requireTarget(targets.thief, victim, 'Choose a player with development cards.');
      const theirs = state.cards?.held[victim] as HeldCard[];
      const [stolen] = theirs.splice(random.int(theirs.length), 1) as [HeldCard];
      state.cards?.held[seat]?.push({ card: stolen.card, isNew: true });
      addToLog(state, { type: 'thief', seat, victim, card: stolen.card });
      break;
    }
    case 'demolish': {
      const { piece, place } = move;
      const isRoad = piece === 'road';
      requireTarget(
        isRoad ? targets.roads : targets.cities,
        place,
        "You can't demolish that. Choose a road at the end of a line, or a city.",
      );
      // What was discovered from there stays on the map.
      if (state.rules?.fog) state.explored = [...exploredHexes(state)];
      const victim = isRoad
        ? (state.roads[place] as number)
        : (state.buildings[place] as Building).seat;
      if (isRoad) state.roads[place] = null;
      else state.buildings[place] = { seat: victim, isCity: false };
      addToLog(state, { type: 'demolish', seat, victim, piece });
      break;
    }
    case 'festival': {
      const { hex } = move;
      requireTarget(targets.festival, hex, 'Choose a hex with a building that is not blocked.');
      const { terrain } = state.hexes[hex] as Hex;
      const { gains, choices } = produce(state, (_, index) => index === hex);
      const hasChoices = choices.some((count) => count > 0);
      addToLog(state, { type: 'festival', seat, terrain, gains, ...(hasChoices && { choices }) });
      startChoosing(state, choices, next);
      break;
    }
    case 'tax': {
      if (targets.tax.length === 0) throw new IllegalMove('Nobody has more cards than you.');
      const taken = targets.tax.map((from) => ({
        seat: from,
        resource: giveRandomCard(state, from, seat, random),
      }));
      addToLog(state, { type: 'tax', seat, taken });
      break;
    }
    case 'surveyor': {
      const [first, second] = move.hexes.map((hex) => {
        requireTarget(targets.surveyor, hex, 'Choose two hexes with a number.');
        return state.hexes[hex] as Hex;
      }) as [Hex, Hex];
      if (first.token === second.token) throw new IllegalMove('Choose two different numbers.');
      const was = [first, second].map(({ terrain, token }) => ({ terrain, token }));
      [first.token, second.token] = [second.token, first.token];
      addToLog(state, { type: 'survey', seat, hexes: was });
      break;
    }
    case 'fleet':
      state.fleet = true;
      addToLog(state, { type: 'play', seat, card: move.card, gained: null });
      break;
    case 'spy':
      requireTarget(targets.spy, move.victim, 'Choose a player with cards.');
      addToLog(state, { type: 'play', seat, card: move.card, gained: null });
      state.phase = { name: 'spying', victim: move.victim, next };
      break;
    case 'masquerade': {
      const { victim } = move;
      requireTarget(targets.masquerade, victim, 'Choose a player to swap with.');
      const mine = state.hands[seat] as Hand;
      state.hands[seat] = state.hands[victim] as Hand;
      state.hands[victim] = mine;
      addToLog(state, { type: 'masquerade', seat, victim });
    }
  }
}

/** The card a spy chose, after seeing them all. */
export function takeAsSpy(state: State, resource: Resource) {
  const { phase, turn } = state;
  if (phase.name !== 'spying') throw new IllegalMove("You can't take a card now.");
  const theirs = state.hands[phase.victim] as Hand;
  if (!RESOURCES.includes(resource) || theirs[resource] === 0) {
    throw new IllegalMove("They don't have that card.");
  }
  theirs[resource]--;
  (state.hands[turn] as Hand)[resource]++;
  addToLog(state, { type: 'spy', seat: turn, victim: phase.victim, resource });
  state.phase = { name: phase.next };
}
