import { CARDS } from './CardPanel.tsx';
import type { Hand } from './index.ts';
import type { LogEntry } from './log.ts';
import { listCards } from './TradePanel.tsx';

/** `nameOf` gives "You" for the player reading it. */
export function describeEntry(entry: LogEntry, nameOf: (seat: number) => string): string {
  const name = nameOf(entry.seat);
  /** For the middle of a sentence. */
  const other = (seat: number) => (nameOf(seat) === 'You' ? 'you' : nameOf(seat));
  switch (entry.type) {
    case 'roll': {
      const gained = entry.gains.flatMap((gain: Hand, seat) =>
        listCards(gain) ? [`${nameOf(seat)} got ${listCards(gain)}.`] : [],
      );
      const sum = entry.dice[0] + entry.dice[1];
      const result = gained.length > 0 || sum === 7 ? gained : ['Nobody got anything.'];
      return [`${name} rolled ${sum}.`, ...result].join(' ');
    }
    case 'build':
      return `${name} built a ${entry.piece}.`;
    case 'bank':
      return `${name} gave the bank ${listCards(entry.give)} for ${listCards(entry.get)}.`;
    case 'trade':
      return `${name} gave ${other(entry.other)} ${listCards(entry.give)} for ${listCards(entry.get)}.`;
    case 'discard':
      return `${name} discarded ${entry.count} cards.`;
    case 'robber': {
      if (entry.victim === null) return `${name} moved the robber.`;
      const stolen = entry.resource ? `1 ${entry.resource}` : 'a card';
      return `${name} moved the robber and stole ${stolen} from ${other(entry.victim)}.`;
    }
    case 'buy':
      return `${name} bought a development card.`;
    case 'play': {
      const card = entry.card === 'knight' ? 'a knight' : CARDS[entry.card].name.toLowerCase();
      const result = entry.gained ? ` and got ${listCards(entry.gained) || 'nothing'}` : '';
      return `${name} played ${card}${result}.`;
    }
    case 'tokens':
      return `${name} swapped tokens for 1 ${entry.get}.`;
    case 'gentle':
      return 'Gentle start: the 7 does nothing yet.';
    case 'stuck':
      return 'The robber stayed put, because every other hex is protected.';
    case 'win':
      return `${name} won the game!`;
  }
}

export function LogPanel({ log, nameOf }: { log: LogEntry[]; nameOf: (seat: number) => string }) {
  return (
    <section aria-label="Game log" className="sfb-log">
      <h3>Game log</h3>
      {log.length === 0 && <p>Nothing has happened yet.</p>}
      {/* Newest first here and turned around by the styles, which keeps it scrolled to the end. */}
      <ol>
        {log.toReversed().map((entry) => (
          <li key={entry.id}>{describeEntry(entry, nameOf)}</li>
        ))}
      </ol>
    </section>
  );
}
