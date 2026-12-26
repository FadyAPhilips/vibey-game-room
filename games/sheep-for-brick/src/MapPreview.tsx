import { createRandom, isCreation, type Options } from '@vibey/engine';
import { useMemo } from 'react';
import './board.css';
import { mapFrom } from './custom.ts';
import { Island } from './Island.tsx';
import { createMap, layOut } from './map.ts';
import type { MapPlan } from './maps.ts';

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
    robber: hexes.some(({ terrain }) => terrain === 'desert')
      ? hexes.findIndex(({ terrain }) => terrain === 'desert')
      : null,
    buildings: corners.map(() => null),
    roads: edges.map(() => null),
    roll: null,
    phase: { name: 'rolling' as const },
  };
}

const describePlayers = ({ players: { min, max } }: MapPlan) =>
  min === max ? min : `${min} to ${max}`;

function describeShuffle({ land, ports, fixedPorts = [] }: MapPlan) {
  const isFixed = ({ terrain, token }: MapPlan['land'][number]) =>
    terrain === 'desert' || (terrain !== 'any' && token !== undefined);
  if (ports.length === 0 && land.every(isFixed)) return 'It looks like this in every game.';
  const hasFixed =
    fixedPorts.length > 0 ||
    land.some(({ terrain, token }) => token !== undefined || !['any', 'desert'].includes(terrain));
  return hasFixed
    ? "This is an example: whatever the map's maker left open is shuffled for every game."
    : "This is an example: it's shuffled for every game.";
}

/** The chosen map, on the setup screen. */
export function MapPreview({ options }: { options: Options }) {
  const plan = useMemo(() => mapFrom(options), [options]);
  const example = useMemo(() => exampleOf(plan), [plan]);
  return (
    <>
      <h2>{isCreation(options.map) ? plan.name : `${plan.name} map`}</h2>
      <div className="sfb-preview">
        {/* The key stops the robber sliding over from the last map. */}
        <Island key={plan.name} view={example} freshRoll={null} spots={null} onPick={() => {}} />
      </div>
      <p>
        {example.hexes.length} hexes, for {describePlayers(plan)} players. {describeShuffle(plan)}
      </p>
    </>
  );
}
