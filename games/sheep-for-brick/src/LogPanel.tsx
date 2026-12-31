import type { BoardChat } from '@vibey/engine';
import { type FormEvent, Fragment, type ReactNode, useState } from 'react';
import { DevelopmentFace } from './CardFace.tsx';
import { CARDS } from './cardNames.ts';
import type { Hand } from './index.ts';
import type { LogEntry } from './log.ts';
import { countCards } from './robber.ts';
import { HexPicture } from './scenery.tsx';
import { Figure, HiddenCard, NameTag, PieceIcon, SignIcon } from './signs.tsx';
import { Cards, listCards, Mark, NOTHING } from './TradePanel.tsx';
import { describeGood } from './trade.ts';

/** `nameOf` gives "You" for the player reading it. */
function describeEntry(entry: LogEntry, nameOf: (seat: number) => string): string {
  const name = nameOf(entry.seat);
  /** For the middle of a sentence. */
  const other = (seat: number) => (nameOf(seat) === 'You' ? 'you' : nameOf(seat));
  const listGains = (gains: Hand[], choices: number[] = []) => [
    ...gains.flatMap((gain, seat) =>
      listCards(gain) ? [`${nameOf(seat)} got ${listCards(gain)}.`] : [],
    ),
    ...choices.flatMap((count, seat) =>
      count > 0 ? [`${nameOf(seat)} can choose ${count} from the Merchant.`] : [],
    ),
  ];
  switch (entry.type) {
    case 'roll': {
      const gained = listGains(entry.gains, entry.choices);
      const sum = entry.dice[0] + entry.dice[1];
      const result = gained.length > 0 || sum === 7 ? gained : ['Nobody got anything.'];
      const how = entry.by === 'loaded' ? 'chose' : 'rolled';
      const alone = entry.by === 'personal' ? ' for one player only' : '';
      return [`${name} ${how} ${sum}${alone}.`, ...result].join(' ');
    }
    case 'festival':
      return [
        `${name} held a festival on ${entry.terrain}.`,
        ...listGains(entry.gains, entry.choices),
      ].join(' ');
    case 'spoil':
      return `${name} lost ${describeGood(entry.count, 'token')}.`;
    case 'deny':
      return `${name} denied ${other(entry.other)} the ${CARDS[entry.card].name}.`;
    case 'thief': {
      const card = entry.card ? CARDS[entry.card].name : 'a development card';
      return `${name} took ${card} from ${other(entry.victim)}.`;
    }
    case 'spy': {
      const card = entry.resource ? `1 ${entry.resource}` : 'a card';
      return `${name} spied on ${other(entry.victim)} and took ${card}.`;
    }
    case 'tax': {
      const list = entry.taken.map(
        ({ seat, resource }) => `${resource ? `1 ${resource}` : 'a card'} from ${other(seat)}`,
      );
      return `${name} collected taxes: ${list.join(', ')}.`;
    }
    case 'demolish':
      return entry.piece === 'road'
        ? `${name} demolished a road of ${other(entry.victim)}.`
        : `${name} turned a city of ${other(entry.victim)} back into a settlement.`;
    case 'survey': {
      const [first, second] = entry.hexes.map(({ terrain, token }) => `${terrain} ${token}`);
      return `${name} swapped the numbers of ${first} and ${second}.`;
    }
    case 'masquerade':
      return `${name} swapped all cards with ${other(entry.victim)}.`;
    case 'build':
      return `${name} built a ${entry.piece}.`;
    case 'reshuffle':
      return 'Most players wanted a new map. The player order was shuffled too.';
    case 'moved':
      return `${name} moved a road.`;
    case 'reveal': {
      const cards =
        entry.count === 1 ? 'a victory point card' : `${entry.count} victory point cards`;
      return `${name} showed ${cards}, for ${entry.points} points in all.`;
    }
    case 'explore': {
      const found = entry.hexes.map(({ terrain, token }) =>
        token ? `${terrain} ${token}` : terrain,
      );
      return `${name} discovered ${found.join(', ')}.`;
    }
    case 'chaos':
      return 'Chaos mode: the numbers moved.';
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
    case 'rogue': {
      const moved = entry.isSent ? `${name} moved the Rogue` : 'The Rogue moved';
      return entry.victim === null
        ? `${moved}.`
        : `${moved}, and it took 1 ${entry.resource} from ${other(entry.victim)} for the bank.`;
    }
    case 'merchant':
      return `${name} moved the Merchant.`;
    case 'choose':
      return `${name} chose ${listCards(entry.cards)} from the Merchant.`;
    case 'king':
      return `${name} reached ${entry.points} points! A clear lead one round from now wins the game.`;
    case 'dethroned':
      return `${name} had no clear lead after a full round, so the game goes on.`;
    case 'award': {
      const award = entry.award === 'road' ? 'longest road' : 'largest army';
      const from = entry.from === null ? '' : ` from ${other(entry.from)}`;
      return `${name} took the ${award}${from}.`;
    }
    case 'lost':
      return `${name} lost the longest road.`;
    case 'buy':
      return `${name} bought a development card.`;
    case 'play': {
      const card = entry.card === 'knight' ? 'a knight' : CARDS[entry.card].name.toLowerCase();
      const result = entry.gained ? ` and got ${listCards(entry.gained) || 'nothing'}` : '';
      return `${name} played ${card}${result}.`;
    }
    case 'gentle':
      return 'Gentle start: the 7 does nothing yet.';
    case 'stuck':
      return 'The robber stayed put, because every other hex is protected.';
    case 'timeout':
      return `${name} ran out of time.`;
    case 'win':
      return `${name} won the game!`;
  }
}

/** Entries that no picture explains well keep their sentence. */
function isSpelledOut({ type }: LogEntry) {
  return [
    'reshuffle',
    'chaos',
    'king',
    'reveal',
    'dethroned',
    'gentle',
    'stuck',
    'timeout',
    'win',
  ].includes(type);
}

/** What happened, in pictures. Screen readers get the sentence instead. */
export function LogLine({ entry, nameOf }: { entry: LogEntry; nameOf: (seat: number) => string }) {
  const words = describeEntry(entry, nameOf);
  const name = nameOf(entry.seat);
  const tag = (seat: number) => <NameTag seat={seat}>{nameOf(seat)}</NameTag>;
  if (isSpelledOut(entry)) {
    return words.startsWith(name) ? (
      <>
        {tag(entry.seat)}
        {words.slice(name.length)}
      </>
    ) : (
      words
    );
  }
  return (
    <>
      <span className="sfb-words">{words}</span>
      <span aria-hidden="true" className="sfb-pictures">
        <span>{pictureOf(entry, tag)}</span>
        {(entry.type === 'roll' || entry.type === 'festival') &&
          entry.gains.map((gain, seat) => {
            const choices = entry.choices?.[seat] ?? 0;
            return countCards(gain) + choices > 0 ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
              <span key={seat} className="sfb-got">
                {tag(seat)}
                <Cards goods={gain} />
                {choices > 0 && (
                  <>
                    <Figure name="merchant" /> {choices}
                  </>
                )}
              </span>
            ) : null;
          })}
      </span>
    </>
  );
}

function pictureOf(entry: LogEntry, tag: (seat: number) => ReactNode): ReactNode {
  const who = tag(entry.seat);
  switch (entry.type) {
    case 'roll':
      return (
        <>
          {who} {entry.by ? <DevelopmentFace card={entry.by} /> : <SignIcon name="dice" />}{' '}
          <strong>{entry.dice[0] + entry.dice[1]}</strong>
        </>
      );
    case 'build':
      return (
        <>
          {who} <PieceIcon piece={entry.piece} seat={entry.seat} />
        </>
      );
    case 'moved':
      return (
        <>
          {who} <Mark name="swap" /> <PieceIcon piece="road" seat={entry.seat} />
        </>
      );
    case 'explore':
      return (
        <>
          {who}
          {entry.hexes.map(({ terrain, token }, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a list that never changes
            <span key={i} className="sfb-found">
              <HexPicture terrain={terrain} />
              {token && <strong>{token}</strong>}
            </span>
          ))}
        </>
      );
    case 'bank':
      return (
        <>
          {who} <Cards goods={entry.give} /> <Mark name="bank" /> <Cards goods={entry.get} />
        </>
      );
    case 'trade':
      return (
        <>
          {who} <Cards goods={entry.give} /> <Mark name="swap" /> <Cards goods={entry.get} />
          {tag(entry.other)}
        </>
      );
    case 'discard':
      return (
        <>
          {who} <SignIcon name="cards" /> <strong>−{entry.count}</strong>
        </>
      );
    case 'robber':
    case 'rogue':
      return (
        <>
          {(entry.type === 'robber' || entry.isSent) && who} <Figure name={entry.type} />
          {entry.victim !== null && (
            <>
              {entry.resource ? (
                <Cards goods={{ ...NOTHING, [entry.resource]: 1 }} />
              ) : (
                <HiddenCard />
              )}
              <Mark name="from" /> {tag(entry.victim)}
            </>
          )}
        </>
      );
    case 'merchant':
      return (
        <>
          {who} <Figure name="merchant" />
        </>
      );
    case 'festival':
      return (
        <>
          {who} <DevelopmentFace card="festival" />
          <span className="sfb-found">
            <HexPicture terrain={entry.terrain} />
          </span>
        </>
      );
    case 'spoil':
      return (
        <>
          {who} <SignIcon name="tokens" /> <strong>−{entry.count}</strong>
        </>
      );
    case 'deny':
      return (
        <>
          {who} <DevelopmentFace card="deny" /> {tag(entry.other)}
          <DevelopmentFace card={entry.card} />
        </>
      );
    case 'thief':
      return (
        <>
          {who} <DevelopmentFace card="thief" />
          {entry.card ? <DevelopmentFace card={entry.card} /> : <HiddenCard />}
          <Mark name="from" /> {tag(entry.victim)}
        </>
      );
    case 'spy':
    case 'tax':
      return (
        <>
          {who} <DevelopmentFace card={entry.type} />
          {(entry.type === 'spy'
            ? [{ seat: entry.victim, resource: entry.resource }]
            : entry.taken
          ).map(({ seat, resource }) => (
            <Fragment key={seat}>
              {resource ? <Cards goods={{ ...NOTHING, [resource]: 1 }} /> : <HiddenCard />}
              <Mark name="from" /> {tag(seat)}
            </Fragment>
          ))}
        </>
      );
    case 'demolish':
      return (
        <>
          {who} <DevelopmentFace card="demolish" />
          <PieceIcon piece={entry.piece} seat={entry.victim} />
        </>
      );
    case 'survey':
      return (
        <>
          {who} <DevelopmentFace card="surveyor" />
          {entry.hexes.map(({ terrain, token }, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a list that never changes
            <Fragment key={i}>
              {i > 0 && <Mark name="swap" />}
              <span className="sfb-found">
                <HexPicture terrain={terrain} />
                <strong>{token}</strong>
              </span>
            </Fragment>
          ))}
        </>
      );
    case 'masquerade':
      return (
        <>
          {who} <DevelopmentFace card="masquerade" /> {tag(entry.victim)}
        </>
      );
    case 'choose':
      return (
        <>
          {who} <Figure name="merchant" /> <Cards goods={entry.cards} />
        </>
      );
    case 'buy':
      return (
        <>
          {who} <SignIcon name="development" /> <strong>+1</strong>
        </>
      );
    case 'play':
      return (
        <>
          {who} <DevelopmentFace card={entry.card} />
          {entry.gained && <Cards goods={entry.gained} />}
        </>
      );
    case 'award':
      return (
        <>
          {who} <SignIcon name={entry.award === 'road' ? 'road' : 'knights'} /> <strong>+2</strong>
          {entry.from !== null && (
            <>
              {tag(entry.from)} <strong>−2</strong>
            </>
          )}
        </>
      );
    case 'lost':
      return (
        <>
          {who} <SignIcon name="road" /> <strong>−2</strong>
        </>
      );
    default:
      return null;
  }
}

/** What happened, with what players wrote in between. */
export function LogPanel({
  log,
  chat,
  nameOf,
}: {
  log: LogEntry[];
  chat: BoardChat;
  nameOf: (seat: number) => string;
}) {
  const latest = log.at(-1)?.id ?? 0;
  // Newest first here and turned around by the styles, which keeps it scrolled to the end.
  const lines = [
    ...log.map((entry) => ({ after: entry.id, key: `log ${entry.id}`, entry })),
    ...chat.messages.map((said) => ({ after: said.after, key: `chat ${said.id}`, said })),
  ].sort((a, b) => a.after - b.after);
  return (
    <section aria-label="Game log" className="sfb-log">
      <h3>Game log</h3>
      {lines.length === 0 && <p>Nothing has happened yet.</p>}
      <ol>
        {lines.toReversed().map((line) => (
          <li key={line.key} className={'said' in line ? 'sfb-said' : undefined}>
            {'said' in line ? (
              <>
                <NameTag seat={line.said.seat}>{nameOf(line.said.seat)}</NameTag> {line.said.text}
              </>
            ) : (
              <LogLine entry={line.entry} nameOf={nameOf} />
            )}
          </li>
        ))}
      </ol>
      {chat.canWrite && <ChatBox chat={chat} latest={latest} />}
    </section>
  );
}

function ChatBox({ chat, latest }: { chat: BoardChat; latest: number }) {
  const [text, setText] = useState('');
  async function send(event: FormEvent) {
    event.preventDefault();
    const written = text.trim();
    if (!written) return;
    // Cleared at once, so that the next message can be typed. It comes back if this one fails.
    setText('');
    if (!(await chat.send(written, latest))) setText((newer) => newer || written);
  }
  return (
    <form className="sfb-chat" onSubmit={send}>
      <input
        aria-label="Message"
        placeholder="Say something"
        maxLength={200}
        autoComplete="off"
        enterKeyHint="send"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" aria-label="Send" title="Send">
        ➤
      </button>
      {chat.problem && <small role="alert">{chat.problem}</small>}
    </form>
  );
}
