import type { GameInfo } from '@vibey/engine';
import { useState } from 'react';
import { creations } from '../api.ts';
import { useAction } from './useAction.ts';

/** Saves what a match was played on, such as the map, as the player's own. */
export function CopyPlayed({
  game,
  matchId,
  endedAt,
}: {
  game: GameInfo;
  matchId: string;
  endedAt: string | undefined;
}) {
  const noun = game.creations?.name ?? '';
  const { busy, error, run } = useAction();
  const [copyId, setCopyId] = useState<string>();
  // In a new tab, because leaving a room could hand it to another host.
  if (copyId) {
    return (
      <a href={`/games/${game.id}/creations/${copyId}`} target="_blank" rel="noreferrer">
        Saved. Edit your {noun}
      </a>
    );
  }
  const day = (endedAt ? new Date(endedAt) : new Date()).toLocaleDateString(undefined, {
    dateStyle: 'medium',
  });
  const name = `${noun[0]?.toUpperCase()}${noun.slice(1)} of ${day}`;
  return (
    <>
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={() => run(async () => setCopyId((await creations.copyPlayed(matchId, name)).id))}
      >
        Copy this {noun}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
