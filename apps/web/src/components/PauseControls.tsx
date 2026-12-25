import type { RoomView } from '@vibey/protocol';
import { rooms } from '../api.ts';

/** Pausing for the host, and what to do while a game is paused. */
export function PauseControls({
  room: { code, players },
  isPaused,
  isHost,
  disabled,
  run,
}: {
  room: RoomView;
  isPaused: boolean;
  isHost: boolean;
  disabled: boolean;
  run: (action: () => Promise<unknown>) => void;
}) {
  if (!isPaused) {
    if (!isHost) return null;
    return (
      <section className="start">
        <button type="button" disabled={disabled} onClick={() => run(() => rooms.pause(code))}>
          Pause game
        </button>
      </section>
    );
  }

  const away = players.filter((player) => !player.online).map((player) => player.name);
  return (
    <section className="start">
      <p>
        {away.length > 0
          ? `Saved. Waiting for ${away.join(', ')} to come back.`
          : isHost
            ? 'Everyone is here.'
            : 'Everyone is here. Waiting for the host to resume.'}
      </p>
      <div className="actions">
        {isHost && (
          <button
            type="button"
            disabled={disabled || away.length > 0}
            onClick={() => run(() => rooms.resume(code))}
          >
            Resume game
          </button>
        )}
        <button
          type="button"
          className="quiet"
          disabled={disabled}
          onClick={() => {
            if (window.confirm("End this game for everyone? It can't be resumed.")) {
              run(() => rooms.endPaused(code));
            }
          }}
        >
          End game
        </button>
      </div>
    </section>
  );
}
