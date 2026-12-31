import { useCallback } from 'react';
import { creations } from '../api.ts';
import { useSaved } from './useSaved.ts';

/** What this player has made for a game. */
export const useCreations = (gameId: string, wanted: boolean) =>
  useSaved(
    useCallback(() => creations.list(gameId), [gameId]),
    wanted,
  );
