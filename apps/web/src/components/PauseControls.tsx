import type { RoomView } from '@vibey/protocol';
import { rooms } from '../api.ts';

/** What to do while a game is paused. */
export function PauseControls({
  room: { code, players },
  isHost,
  disabled,
  run,
}: {
  room: RoomView;
  isHost: boolean;
  disabled: boolean;
  run: (action: () => Promise<unknown>) => void;
}) {
  const away = players.filter((player) => !player.online).map((player) => player.name);
  return (
    <section className="strip">
      <p>
        {away.length > 0
          ? `Saved. Waiting for ${away.join(', ')} to come back.`
          : isHost
            ? 'Everyone is here.'
            : 'Everyone is here. Waiting for the host to resume.'}
      </p>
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
    </section>
  );
}
