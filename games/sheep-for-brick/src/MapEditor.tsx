import type { EditorProps } from '@vibey/engine';
import { type PointerEvent, useDeferredValue, useMemo, useState } from 'react';
import './map-editor.css';
import { Icon } from './art.tsx';
import {
  CANVAS,
  CUSTOM_MAPS,
  type CustomMap,
  inOrder,
  NUMBERS,
  PLAYERS,
  placeOf,
} from './custom.ts';
import { MapPreview } from './MapPreview.tsx';
import {
  type CoastPlace,
  centreOf,
  coastOf,
  hasRoomForPort,
  isSamePlace,
  type LandHex,
  layOut,
  portsThatFit,
  RESOURCES,
  type Resource,
  SIDES,
} from './map.ts';
import { HexPicture } from './scenery.tsx';

type Terrain = LandHex['terrain'] | 'water';
const TERRAINS: Terrain[] = ['any', ...RESOURCES, 'desert', 'water'];
const COLORS: Partial<Record<Terrain, string>> = { any: '#c3b994', water: '#58b3c9' };
const nameOf = (terrain: Terrain) => (terrain === 'any' ? 'any resource' : terrain);

/** What a hex looks like. Water and hexes of any resource are plain, so the rest stands out. */
const Picture = ({ terrain }: { terrain: Terrain }) =>
  terrain === 'any' || terrain === 'water' ? null : <HexPicture terrain={terrain} />;

const TABS = {
  land: {
    name: 'Land',
    clear: 'Clear',
    help: 'Click or drag to draw. A hex of any resource gets a shuffled one for every game.',
  },
  numbers: {
    name: 'Numbers',
    clear: 'Clear numbers',
    help: 'Click or drag over land to fix its number. The other numbers are shuffled for every game.',
  },
  ports: {
    name: 'Ports',
    clear: 'Clear ports',
    help: 'Click a dot on the coast to put the port there. Click it again to remove it.',
  },
};
type Tab = keyof typeof TABS;

const CELLS = Array.from({ length: CANVAS.rows * CANVAS.columns }, (_, i) => {
  const row = Math.floor(i / CANVAS.columns);
  const column = i % CANVAS.columns;
  return { ...placeOf(column, row), row, column };
});
// Hexes with sides of length 1, as a share of the whole canvas.
const WIDTH = CANVAS.columns + 0.5;
const HEIGHT = CANVAS.rows * 1.5 + 0.5;

const COUNTS = Array.from({ length: PLAYERS.max - PLAYERS.min + 1 }, (_, i) => PLAYERS.min + i);

/** "Row 1, hex 2", as a player would count them. */
const describePlace = ({ q, r }: { q: number; r: number }) =>
  `Row ${r + 1}, hex ${(centreOf({ q, r }).x - (r % 2)) / 2 + 1}`;

/** Where players draw a map. */
export function MapEditor({ data: map, disabled, onChange }: EditorProps<CustomMap>) {
  const [tab, setTab] = useState<Tab>('land');
  const [terrain, setTerrain] = useState<Terrain>('any');
  const [number, setNumber] = useState<number | null>(6);
  const [portKind, setPortKind] = useState<Resource | null>(null);
  const hexAt = useMemo(
    () => new Map(map.hexes.map((hex) => [`${hex.q},${hex.r}`, hex])),
    [map.hexes],
  );

  function paint(index: number) {
    const cell = CELLS[index];
    if (!cell || disabled || tab === 'ports') return;
    const { q, r } = cell;
    const shown = hexAt.get(`${q},${r}`);
    if (tab === 'numbers' && (!shown || shown.terrain === 'desert')) return;
    onChange((old) => {
      const hexes = old.hexes.filter((hex) => hex.q !== q || hex.r !== r);
      const before = old.hexes.find((hex) => hex.q === q && hex.r === r);
      if (tab === 'numbers') {
        if (!before) return old;
        const { token: _, ...hex } = before;
        return {
          ...old,
          hexes: inOrder([...hexes, number === null ? hex : { ...hex, token: number }]),
        };
      }
      if (terrain !== 'water') {
        const token = terrain === 'desert' ? undefined : before?.token;
        hexes.push(token === undefined ? { q, r, terrain } : { q, r, terrain, token });
      }
      return withLand(old, hexes);
    });
  }
  /** Touch keeps sending events to the first hex, so this looks up the one under the finger. */
  function paintUnder(event: PointerEvent) {
    if (!(event.buttons & 1)) return;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const cell = under instanceof HTMLElement ? under.dataset.cell : undefined;
    if (cell !== undefined) paint(Number(cell));
  }

  function clear() {
    onChange((old) => {
      if (tab === 'land') return withLand(old, []);
      if (tab === 'ports') return { ...old, ports: [] };
      return { ...old, hexes: old.hexes.map(({ token: _, ...hex }) => hex) };
    });
  }

  function setPlayers(players: Partial<CustomMap['players']>) {
    onChange((old) => {
      const next = { ...old.players, ...players };
      // Whichever was just chosen wins.
      if (next.min > next.max) next.min = next.max = players.min ?? players.max ?? next.min;
      return { ...old, players: next };
    });
  }

  // Shuffling the example can wait while someone is drawing.
  const drawn = useDeferredValue(map);
  const problems = useMemo(() => CUSTOM_MAPS.problems(drawn), [drawn]);
  const example = useMemo(
    () => ({ map: { id: '', name: 'Example', data: drawn, savedAt: '' } }),
    [drawn],
  );

  return (
    <div className="sfb-editor">
      <section aria-label="Drawing">
        <fieldset className="sfb-tools sfb-tabs">
          <legend>What to change</legend>
          {(Object.keys(TABS) as Tab[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={tab === option}
              onClick={() => setTab(option)}
            >
              {TABS[option].name}
            </button>
          ))}
        </fieldset>
        <div className="sfb-tools">
          {tab === 'land' &&
            TERRAINS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={terrain === option}
                onClick={() => setTerrain(option)}
              >
                <span className="sfb-swatch" style={{ background: COLORS[option] }}>
                  <Picture terrain={option} />
                </span>
                {nameOf(option)}
              </button>
            ))}
          {tab === 'numbers' &&
            [null, ...NUMBERS].map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={number === option}
                onClick={() => setNumber(option)}
              >
                {option ?? 'any number'}
              </button>
            ))}
          {tab === 'ports' &&
            [null, ...RESOURCES].map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={portKind === option}
                onClick={() => setPortKind(option)}
              >
                {option && <Icon resource={option} />}
                {option ? `${option} 2:1` : 'anything 3:1'}
              </button>
            ))}
          <button
            type="button"
            className="quiet"
            disabled={disabled || map.hexes.length === 0}
            onClick={clear}
          >
            {TABS[tab].clear}
          </button>
        </div>
        <div
          className="sfb-canvas"
          style={{ aspectRatio: (WIDTH * Math.sqrt(3)) / HEIGHT }}
          onPointerDown={paintUnder}
          onPointerMove={paintUnder}
        >
          {CELLS.map((cell, i) => {
            const hex = hexAt.get(`${cell.q},${cell.r}`);
            const shown = hex?.terrain ?? 'water';
            return (
              <button
                key={`${cell.q},${cell.r}`}
                type="button"
                className="sfb-cell"
                data-cell={i}
                aria-label={`${describePlace(cell)}: ${nameOf(shown)}${hex?.token ? ` ${hex.token}` : ''}`}
                disabled={disabled || tab === 'ports'}
                style={{
                  background: COLORS[shown],
                  left: `${((cell.column + (cell.row % 2) / 2) / WIDTH) * 100}%`,
                  top: `${((cell.row * 1.5) / HEIGHT) * 100}%`,
                  width: `${100 / WIDTH}%`,
                  height: `${200 / HEIGHT}%`,
                }}
                onClick={() => paint(i)}
              >
                <Picture terrain={shown} />
                {hex?.token && (
                  <span
                    className={
                      hex.token === 6 || hex.token === 8
                        ? 'sfb-number sfb-red-number'
                        : 'sfb-number'
                    }
                  >
                    {hex.token}
                  </span>
                )}
              </button>
            );
          })}
          <Ports
            map={map}
            kind={portKind}
            isEditing={tab === 'ports'}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
        <p>{TABS[tab].help}</p>
        {tab === 'ports' && (
          <label className="sfb-more-ports">
            <input
              type="checkbox"
              checked={map.morePorts !== false}
              disabled={disabled}
              onChange={(event) => {
                const morePorts = event.target.checked;
                onChange((old) => ({ ...old, morePorts }));
              }}
            />
            Add shuffled ports on the rest of the coast
          </label>
        )}
        <div className="sfb-limits">
          {(['min', 'max'] as const).map((limit) => (
            <label key={limit}>
              {limit === 'min' ? 'Fewest players' : 'Most players'}
              <select
                value={map.players[limit]}
                disabled={disabled}
                onChange={(event) => setPlayers({ [limit]: Number(event.target.value) })}
              >
                {COUNTS.map((count) => (
                  <option key={count}>{count}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>
      {/* Beside the canvas and not above it, so that nothing moves while someone is drawing. */}
      <section aria-label="Result">
        {problems.length === 0 ? (
          <>
            <MapPreview options={example} />
            <p>Ready to play. Once it's saved, choose it under Game setup when you host a room.</p>
          </>
        ) : (
          <div className="empty">
            <p>You can save this map now, but it can't be played yet:</p>
            <ul>
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

/** Ports go when their stretch of coast does. */
function withLand(map: CustomMap, hexes: LandHex[]): CustomMap {
  const land = inOrder(hexes);
  const ports = portsThatFit(map.ports ?? [], land);
  return {
    ...map,
    hexes: land,
    ports: ports.map(({ q, r, side, resource }) => ({ q, r, side, resource })),
  };
}

/** The fixed ports, and while editing them, everywhere another could go. */
function Ports({
  map,
  kind,
  isEditing,
  disabled,
  onChange,
}: {
  map: CustomMap;
  kind: Resource | null;
  isEditing: boolean;
} & Omit<EditorProps<CustomMap>, 'data'>) {
  const { hexes, ports = [] } = map;
  const layout = layOut(hexes);
  const coast = useMemo(() => coastOf(hexes, layOut(hexes)), [hexes]);
  const taken = coast.filter((place) => ports.some((port) => isSamePlace(port, place)));

  function change({ q, r, side }: CoastPlace) {
    onChange((old) => {
      const all = old.ports ?? [];
      const before = all.find((port) => isSamePlace(port, { q, r, side }));
      const others = all.filter((port) => port !== before);
      const isRemoved = before?.resource === kind;
      return { ...old, ports: isRemoved ? others : [...others, { q, r, side, resource: kind }] };
    });
  }

  return coast.map((place) => {
    const { q, r, side, edge } = place;
    const port = ports.find((other) => isSamePlace(other, place));
    if (!port && !(isEditing && hasRoomForPort(place, taken, layout))) return null;
    const step = SIDES[side] ?? { name: '', q: 0, r: 0 };
    // Just past the edge, so it doesn't cover the number.
    const { x, y } = centreOf({ q: q + step.q * 0.6, r: r + step.r * 0.6 });
    const style = {
      left: `${((x / 2 + 0.5) / WIDTH) * 100}%`,
      top: `${((y / 2 + 1) / HEIGHT) * 100}%`,
    };
    const where = `${describePlace(place)}, ${step.name}`;
    const name = port ? `${port.resource ?? 'anything'} port` : 'no port';
    const content = port && (port.resource ? <Icon resource={port.resource} /> : '3:1');
    return isEditing ? (
      <button
        key={edge}
        type="button"
        className={port ? 'sfb-place sfb-has-port' : 'sfb-place'}
        aria-label={`${where}: ${name}`}
        disabled={disabled}
        style={style}
        onClick={() => change(place)}
      >
        {content}
      </button>
    ) : (
      <span
        key={edge}
        role="img"
        className="sfb-place sfb-has-port"
        aria-label={`${where}: ${name}`}
        style={style}
      >
        {content}
      </span>
    );
  });
}
