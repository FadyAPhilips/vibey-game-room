import { createRandom, type Options } from '@vibey/engine';
import { useMemo } from 'react';
import './board.css';
import { Island } from './Island.tsx';
import { createMap, layOut } from './map.ts';
import { type MapPlan, mapFrom } from './maps.ts';

/** Always the same shuffle, so everyone in the room sees the same example. */
function exampleOf(plan: MapPlan) {
  let value = 7;
  const random = createRandom((max) => {
    value = (value * 48271) % 2147483647;
    return value % max;
  });
  const { hexes, ports } = createMap(plan, random);
  const { corners, edges } = layOut(hexes);
  return {
    hexes,
    ports,
    robber: hexes.findIndex(({ terrain }) => terrain === 'desert'),
    buildings: corners.map(() => null),
    roads: edges.map(() => null),
    roll: null,
    phase: { name: 'rolling' as const },
  };
}

/** The chosen map, on the setup screen. */
export function MapPreview({ options }: { options: Options }) {
  const plan = mapFrom(options);
  const example = useMemo(() => exampleOf(plan), [plan]);
  return (
    <>
      <h2>{plan.name} map</h2>
      <div className="sfb-preview">
        {/* The key stops the robber sliding over from the last map. */}
        <Island key={plan.name} view={example} freshRoll={null} spots={null} onPick={() => {}} />
      </div>
      <p>
        {example.hexes.length} hexes, for {plan.players.min} to {plan.players.max} players. This is
        an example: it's shuffled for every game.
      </p>
    </>
  );
}
