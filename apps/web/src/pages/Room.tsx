import { gamesWithLog, previews } from '@vibey/catalog/ui';
import type { RoomView } from '@vibey/protocol';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { messageFrom, rooms } from '../api.ts';
import { Countdown } from '../components/Countdown.tsx';
import { GameSetup } from '../components/GameSetup.tsx';
import { InviteFriends } from '../components/InviteFriends.tsx';
import { LogButton } from '../components/LogButton.tsx';
import { Match } from '../components/Match.tsx';
import { MatchEnd } from '../components/MatchEnd.tsx';
import { Notice } from '../components/Notice.tsx';
import { PauseControls } from '../components/PauseControls.tsx';
import { RoomPlayers } from '../components/RoomPlayers.tsx';
import { TopBar } from '../components/TopBar.tsx';
import { useChat } from '../components/useChat.ts';
import { useCreations } from '../components/useCreations.ts';
import { useLiveRoom } from '../components/useLiveRoom.ts';
import { Spectators, WatchedRoom } from '../components/WatchedRoom.tsx';
import { findGame } from '../games.ts';
import { isMuted, playSound, setMuted, YOUR_TURN } from '../sound.ts';

export function Room({ userId }: { userId: string }) {
  const { code = '' } = useParams();
  return <RoomLoader key={code} code={code} userId={userId} />;
}

/** Shows an invitation to visitors, and the live room to players who have joined. */
function RoomLoader({ code, userId }: { code: string; userId: string }) {
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [isWatching, setIsWatching] = useState(false);

  useEffect(() => {
    let current = true;
    rooms.get(code).then(
      (loaded) => current && setRoom(loaded),
      (cause) => current && setError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  async function join() {
    setBusy(true);
    setError('');
    try {
      setRoom(await rooms.join(code));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!room) {
    return <Notice title="Room">{error ? <p role="alert">{error}</p> : <p>Loading…</p>}</Notice>;
  }
  if (room.players.some((player) => player.id === userId)) {
    return <JoinedRoom initial={room} userId={userId} />;
  }

  if (isWatching) {
    return (
      <WatchedRoom
        initial={room}
        userId={userId}
        busy={busy}
        error={error}
        onJoin={join}
        onJoined={setRoom}
      />
    );
  }

  const canWatch = room.playing && room.allowSpectators && findGame(room.gameId)?.spectators;
  const host = room.players.find((player) => player.id === room.hostId);
  const isFull = room.players.length >= room.maxPlayers;
  return (
    <Notice title={findGame(room.gameId)?.name}>
      <p>
        {host?.name} is hosting. {room.players.length} of {room.maxPlayers} players are in.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={join} disabled={busy || isFull || room.playing}>
        {room.playing ? 'Match in progress' : isFull ? 'Room is full' : 'Join room'}
      </button>{' '}
      {canWatch && (
        <button type="button" onClick={() => setIsWatching(true)}>
          Watch
        </button>
      )}
    </Notice>
  );
}

function JoinedRoom({ initial, userId }: { initial: RoomView; userId: string }) {
  const { room, connected, isOut, messages, say } = useLiveRoom(initial, 'watch');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  // Small screens have no room for the log beside the board.
  const [showLog, setShowLog] = useState(() => window.matchMedia('(min-width: 75rem)').matches);
  const [hasSound, setHasSound] = useState(() => !isMuted());
  const { code } = initial;
  // The finished match this player is done with. Kept for this tab, so a refresh changes nothing.
  const doneKey = `done:${code}`;
  const [doneId, setDoneId] = useState(() => sessionStorage.getItem(doneKey));
  const { chat, unread } = useChat({ messages, say }, room.match, showLog);
  /** The finished match whose result they closed to look at the board. */
  const [closedId, setClosedId] = useState<string>();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  const canEdit = room.hostId === userId && !room.playing && !isOut;
  const kind = findGame(room.gameId)?.creations;
  const { list: made } = useCreations(room.gameId, canEdit && kind !== undefined);

  const { match: latest } = room;
  const gameName = findGame(room.gameId)?.name ?? '';
  const isMyTurn = !isOut && latest !== undefined && latest.turn.includes(latest.seat);
  useEffect(() => {
    if (isMyTurn) playSound(YOUR_TURN);
    // Visible on the tab while they are doing something else.
    document.title = isMyTurn ? `Your turn! ${gameName}` : gameName;
    return () => {
      document.title = 'Vibey Game Room';
    };
  }, [isMyTurn, gameName]);

  if (isOut) {
    return (
      <Notice title="Room closed">
        <h2>You're no longer in this room</h2>
        <p>The host may have closed it.</p>
      </Notice>
    );
  }

  const isHost = room.hostId === userId;
  /** Left out once this player is back in the setup room. */
  const match = latest?.ended && latest.id === doneId ? undefined : latest;
  function backToSetup() {
    if (!latest) return;
    sessionStorage.setItem(doneKey, latest.id);
    setDoneId(latest.id);
  }
  const game = findGame(room.gameId);
  const missing = room.minPlayers - room.players.length;
  const controls = <RoomPlayers room={room} userId={userId} busy={busy} run={run} />;
  const setup = game?.options && (
    <GameSetup
      options={game.options}
      values={room.options}
      canEdit={canEdit}
      gameId={room.gameId}
      kind={kind}
      made={made}
      disabled={busy}
      onChange={(id, value) => run(() => rooms.setOption(code, id, value))}
    />
  );
  const Preview = previews[room.gameId];
  const count = `${room.players.length}/${room.maxPlayers}`;

  function invite() {
    const link = `${window.location.origin}/rooms/${code}`;
    navigator.clipboard.writeText(link).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => setError(`Could not copy. The link is ${link}`),
    );
  }

  const isReady = room.players.some(({ id, ready }) => id === userId && ready);
  const unready = room.players.filter(({ id, ready }) => !ready && id !== room.hostId);
  const start = !room.playing && (
    <section className="strip">
      {missing > 0 ? (
        <p>
          Waiting for {missing} more {missing === 1 ? 'player' : 'players'}.
        </p>
      ) : isHost ? (
        <>
          <button
            type="button"
            disabled={busy || unready.length > 0}
            onClick={() => run(() => rooms.start(code))}
          >
            Start match
          </button>
          <p>
            {unready.length > 0
              ? `Waiting for ${unready.map(({ name }) => name).join(', ')} to be ready.`
              : 'Everyone is ready.'}
          </p>
        </>
      ) : (
        isReady && <p>Waiting for the host to start.</p>
      )}
      {!isHost && (
        <button
          type="button"
          className={isReady ? 'quiet' : undefined}
          disabled={busy}
          onClick={() => run(() => rooms.setReady(code, !isReady))}
        >
          {isReady ? 'Not ready' : 'Ready'}
        </button>
      )}
    </section>
  );

  // On small screens these are in a menu, which gets out of the way of what they open.
  const closeMenu = () => menu.current?.hidePopover();
  const buttons = (
    <>
      {match && gamesWithLog.includes(room.gameId) && (
        <LogButton
          isShown={showLog}
          unread={unread}
          onClick={() => {
            closeMenu();
            setShowLog(!showLog);
          }}
        />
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
      <button type="button" onClick={invite}>
        <span aria-live="polite">{copied ? 'Link copied' : 'Invite'}</span>
      </button>
      {match && setup && (
        <button type="button" popoverTarget="room-rules" onClick={closeMenu}>
          Rules
        </button>
      )}
      {match && (
        <button type="button" popoverTarget="room-players" onClick={closeMenu}>
          Players {count}
          {room.spectators.length > 0 && ` · ${room.spectators.length} watching`}
        </button>
      )}
      {isHost && match && !match.ended && !match.paused && (
        <button
          type="button"
          disabled={busy || !connected}
          onClick={() => {
            closeMenu();
            run(() => rooms.pause(code));
          }}
        >
          Pause game
        </button>
      )}
    </>
  );

  return (
    <div className={match ? 'room playing' : 'room'}>
      <TopBar back={{ to: `/games/${room.gameId}`, label: 'Game menu' }} title={game?.name}>
        {!connected && <span role="status">Connecting…</span>}
        {match && <Countdown match={match} />}
        {match ? (
          <>
            <button type="button" className="menu-button" popoverTarget="room-menu">
              Menu
              {unread > 0 && <span className="badge">{unread}</span>}
            </button>
            <div id="room-menu" ref={menu} className="menu dropdown" popover="auto">
              {buttons}
            </div>
          </>
        ) : (
          buttons
        )}
      </TopBar>
      {error && <p role="alert">{error}</p>}

      {match ? (
        <>
          <div id="room-players" className="dropdown" popover="auto">
            {controls}
            <Spectators people={room.spectators} />
          </div>
          {setup && (
            <div id="room-rules" className="dropdown" popover="auto">
              {setup}
              {room.playing && <p>The rules can't change during a match.</p>}
            </div>
          )}
          {match.paused && (
            <PauseControls room={room} isHost={isHost} disabled={busy || !connected} run={run} />
          )}
          {match.ended &&
            (closedId === match.id ? (
              <section className="strip">
                <button type="button" onClick={backToSetup}>
                  Play again
                </button>
              </section>
            ) : (
              <MatchEnd
                key={`end ${match.id}`}
                gameId={room.gameId}
                match={match}
                game={game}
                onAgain={backToSetup}
                onClose={() => setClosedId(match.id)}
              />
            ))}
          <Match
            key={match.id}
            gameId={room.gameId}
            match={match}
            disabled={busy || !connected}
            showLog={showLog}
            chat={chat}
            play={(move) => run(() => rooms.move(code, match.id, move))}
          />
        </>
      ) : (
        <main className={setup ? 'lobby' : undefined}>
          {start}
          <div>
            <section aria-label="Players">
              <h2>Players {count}</h2>
              {controls}
              <Spectators people={room.spectators} />
            </section>
            <InviteFriends room={room} />
            {Preview && (
              <section aria-label="Preview">
                <Preview options={room.options} />
              </section>
            )}
          </div>
          {setup && (
            <section aria-label="Game setup">
              <h2>Game setup</h2>
              {setup}
              {!isHost && <p>The host chooses these.</p>}
            </section>
          )}
        </main>
      )}
    </div>
  );
}
