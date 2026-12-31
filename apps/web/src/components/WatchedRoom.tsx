import { Avatar } from '@vibey/avatars/ui';
import { gamesWithLog } from '@vibey/catalog/ui';
import type { Person, RoomView } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { findGame } from '../games.ts';
import { isMuted, setMuted } from '../sound.ts';
import { Countdown } from './Countdown.tsx';
import { LogButton } from './LogButton.tsx';
import { Match } from './Match.tsx';
import { Notice } from './Notice.tsx';
import { TopBar } from './TopBar.tsx';
import { useChat } from './useChat.ts';
import { useLiveRoom } from './useLiveRoom.ts';

/** A match for someone who only watches. They see what everyone at the table can see. */
export function WatchedRoom({
  initial,
  userId,
  busy,
  error,
  onJoin,
  onJoined,
}: {
  initial: RoomView;
  userId: string;
  busy: boolean;
  error: string;
  onJoin: () => void;
  /** They joined in another tab. */
  onJoined: (room: RoomView) => void;
}) {
  const { room, connected, isOut, messages, say } = useLiveRoom(initial, 'spectate');
  const [showLog, setShowLog] = useState(() => window.matchMedia('(min-width: 75rem)').matches);
  const [hasSound, setHasSound] = useState(() => !isMuted());
  const { match, players } = room;
  const { chat, unread } = useChat({ messages, say }, match, showLog);
  const game = findGame(room.gameId);

  const isPlayer = players.some(({ id }) => id === userId);
  useEffect(() => {
    if (isPlayer) onJoined(room);
  }, [isPlayer, room, onJoined]);

  if (isOut) {
    return (
      <Notice title={game?.name}>
        <h2>You can't watch this room</h2>
        <p>It may have closed, the host may have turned watching off, or too many are watching.</p>
      </Notice>
    );
  }
  const isFull = players.length >= room.maxPlayers;
  return (
    <div className="room playing">
      <TopBar back={{ to: `/games/${room.gameId}`, label: 'Game menu' }} title={game?.name}>
        {!connected && <span role="status">Connecting…</span>}
        {match && <Countdown match={match} />}
        <strong className="watching">Watching</strong>
        {gamesWithLog.includes(room.gameId) && (
          <LogButton isShown={showLog} unread={unread} onClick={() => setShowLog(!showLog)} />
        )}
        <button
          type="button"
          aria-pressed={hasSound}
          onClick={() => {
            setMuted(hasSound);
            setHasSound(!hasSound);
          }}
        >
          Sound
        </button>
      </TopBar>
      {error && <p role="alert">{error}</p>}
      {!room.playing && (
        <section className="strip">
          <p>
            {isFull ? 'The next match can start soon.' : 'There is a free seat for the next match.'}
          </p>
          {!isFull && (
            <button type="button" disabled={busy} onClick={onJoin}>
              Join room
            </button>
          )}
        </section>
      )}
      {match && (
        <Match
          key={match.id}
          gameId={room.gameId}
          match={match}
          disabled
          showLog={showLog}
          chat={chat}
          play={() => {}}
        />
      )}
    </div>
  );
}

/** Lets players know who is looking on. */
export function Spectators({ people }: { people: Person[] }) {
  if (people.length === 0) return null;
  return (
    <section aria-label="Watching" className="spectators">
      <strong>Watching:</strong>
      {people.map(({ id, name, picture }) => (
        <span key={id}>
          <Avatar picture={picture} /> {name}
        </span>
      ))}
    </section>
  );
}
