import type { EditorProps } from '@vibey/engine';
import { type PointerEvent, useDeferredValue, useMemo, useState } from 'react';
import './map-editor.css';
import { CANVAS, CUSTOM_MAPS, type CustomMap, inOrder, PLAYERS, placeOf } from './custom.ts';
import { MapPreview } from './MapPreview.tsx';

type Tool = 'land' | 'desert' | 'water';
const TOOLS: Tool[] = ['land', 'desert', 'water'];

const CELLS = Array.from({ length: CANVAS.rows * CANVAS.columns }, (_, i) => {
  const row = Math.floor(i / CANVAS.columns);
  const column = i % CANVAS.columns;
  return { ...placeOf(column, row), row, column };
});
// Hexes with sides of length 1, as a share of the whole canvas.
const WIDTH = CANVAS.columns + 0.5;
const HEIGHT = CANVAS.rows * 1.5 + 0.5;

const COUNTS = Array.from({ length: PLAYERS.max - PLAYERS.min + 1 }, (_, i) => PLAYERS.min + i);

/** Where players draw a map. */
export function MapEditor({ data: map, disabled, onChange }: EditorProps<CustomMap>) {
  const [tool, setTool] = useState<Tool>('land');
  const terrainAt = useMemo(
    () => new Map(map.hexes.map(({ q, r, terrain }) => [`${q},${r}`, terrain])),
    [map.hexes],
  );
  const toolAt = ({ q, r }: { q: number; r: number }): Tool => {
    const terrain = terrainAt.get(`${q},${r}`);
    return terrain ? (terrain === 'any' ? 'land' : terrain) : 'water';
  };

  function paint(index: number) {
    const cell = CELLS[index];
    if (!cell || disabled) return;
    const { q, r } = cell;
    onChange((old) => {
      const hexes = old.hexes.filter((hex) => hex.q !== q || hex.r !== r);
      if (tool !== 'water') hexes.push({ q, r, terrain: tool === 'land' ? 'any' : tool });
      return { ...old, hexes: inOrder(hexes) };
    });
  }
  /** Touch keeps sending events to the first hex, so this looks up the one under the finger. */
  function paintUnder(event: PointerEvent) {
    if (!(event.buttons & 1)) return;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const cell = under instanceof HTMLElement ? under.dataset.cell : undefined;
    if (cell !== undefined) paint(Number(cell));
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
        <div className="sfb-tools">
          {TOOLS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={tool === option}
              onClick={() => setTool(option)}
            >
              <span className={`sfb-swatch sfb-${option}`} />
              {option}
            </button>
          ))}
          <button
            type="button"
            className="quiet"
            disabled={disabled || map.hexes.length === 0}
            onClick={() => onChange((old) => ({ ...old, hexes: [] }))}
          >
            Clear
          </button>
        </div>
        <div
          className="sfb-canvas"
          style={{ aspectRatio: (WIDTH * Math.sqrt(3)) / HEIGHT }}
          onPointerDown={paintUnder}
          onPointerMove={paintUnder}
        >
          {CELLS.map((cell, i) => {
            const shown = toolAt(cell);
            return (
              <button
                key={`${cell.q},${cell.r}`}
                type="button"
                className={`sfb-${shown}`}
                data-cell={i}
                aria-label={`Row ${cell.row + 1}, hex ${cell.column + 1}: ${shown}`}
                disabled={disabled}
                style={{
                  left: `${((cell.column + (cell.row % 2) / 2) / WIDTH) * 100}%`,
                  top: `${((cell.row * 1.5) / HEIGHT) * 100}%`,
                  width: `${100 / WIDTH}%`,
                  height: `${200 / HEIGHT}%`,
                }}
                onClick={() => paint(i)}
              />
            );
          })}
        </div>
        <p>
          Choose land, desert or water, then click or drag. Resources, numbers and ports are
          shuffled for every game.
        </p>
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
