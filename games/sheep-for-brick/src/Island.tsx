import { type CSSProperties, useMemo } from 'react';
import { colorOf, ResourceArt, TERRAIN_COLORS } from './art.tsx';
import type { Piece, View } from './index.ts';
import { type Corner, centreOf, layOut } from './map.ts';

// The map uses a whole-number grid. These turn it into regular hexes with sides of length 1.
const X = Math.sqrt(3) / 2;
const Y = 0.5;
const toScreen = ({ x, y }: { x: number; y: number }) => ({ x: x * X, y: y * Y });

const HEX = 'M0-1 .866-.5V.5L0 1-.866.5V-.5z';
const MARGIN = 0.95;

/** The map with everything on it. Places in `spots` become buttons. */
export function Island({
  view,
  spots,
  onPick,
}: {
  view: View;
  spots: { piece: Piece | 'robber'; places: number[] } | null;
  onPick: (place: number) => void;
}) {
  const { hexes, ports, robber, buildings, roads } = view;
  const { corners, edges } = useMemo(() => layOut(hexes), [hexes]);
  const points = corners.map(toScreen);
  const at = (corner: number) => points[corner] as { x: number; y: number };
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const left = Math.min(...xs) - MARGIN;
  const top = Math.min(...ys) - MARGIN;
  const width = Math.max(...xs) + MARGIN - left;
  const height = Math.max(...ys) + MARGIN - top;

  const middleOf = (edge: number) => {
    const [a, b] = (edges[edge]?.ends ?? [0, 0]).map(at) as [
      { x: number; y: number },
      { x: number; y: number },
    ];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const describeHex = (hex: number) => {
    const { terrain, token } = hexes[hex] ?? {};
    return token ? `${terrain} ${token}` : terrain;
  };
  const describeCorner = (corner: Corner | undefined) =>
    corner?.hexes.map(describeHex).join(', ') ?? '';
  /** Beside the number, so both can be read. */
  const besideToken = (hex: number) => {
    const { x, y } = toScreen(centreOf(hexes[hex] ?? { q: 0, r: 0 }));
    return { x: x + (hexes[hex]?.token ? 0.5 : 0), y: y + 0.1 };
  };
  const positionOf = (piece: Piece | 'robber', place: number) => {
    if (piece === 'robber') return besideToken(place);
    return piece === 'road' ? middleOf(place) : at(place);
  };
  const describe = (piece: Piece | 'robber', place: number) => {
    if (piece === 'robber') return `Move the robber to ${describeHex(place)}`;
    return piece === 'road'
      ? `Build road between ${edges[place]?.ends.map((end) => describeCorner(corners[end])).join(' and ')}`
      : `Build ${piece} at ${describeCorner(corners[place])}`;
  };

  return (
    <div className="sfb-island" style={{ '--ratio': width / height } as CSSProperties}>
      <svg viewBox={`${left} ${top} ${width} ${height}`} role="img" aria-label="The island">
        {ports.map(({ edge, resource }) => {
          const middle = middleOf(edge);
          const land = toScreen(centreOf(hexes[edges[edge]?.hexes[0] ?? 0] ?? { q: 0, r: 0 }));
          const x = middle.x + (middle.x - land.x) * 0.62;
          const y = middle.y + (middle.y - land.y) * 0.62;
          return (
            <g key={edge}>
              {edges[edge]?.ends.map((end) => (
                <line key={end} x1={x} y1={y} x2={at(end).x} y2={at(end).y} className="sfb-pier" />
              ))}
              <circle cx={x} cy={y} r=".36" className="sfb-port" />
              {resource && (
                <g transform={`translate(${x - 0.17} ${y - 0.29}) scale(.034)`}>
                  <ResourceArt resource={resource} />
                </g>
              )}
              <text x={x} y={y + (resource ? 0.24 : 0.07)} className="sfb-port-rate">
                {resource ? '2:1' : '3:1'}
              </text>
            </g>
          );
        })}

        {hexes.map(({ q, r, terrain, token }, hex) => {
          const { x, y } = toScreen(centreOf({ q, r }));
          const isRed = token === 6 || token === 8;
          return (
            <g key={`${q},${r}`} transform={`translate(${x} ${y})`}>
              <path d={HEX} fill={TERRAIN_COLORS[terrain]} className="sfb-hex" />
              {terrain !== 'desert' && (
                <g transform="translate(-.29 -.76) scale(.058)">
                  <ResourceArt resource={terrain} />
                </g>
              )}
              {token && (
                <g className={isRed ? 'sfb-token sfb-red' : 'sfb-token'}>
                  <circle cy=".24" r=".31" />
                  <text y=".32">{token}</text>
                  {/* One dot for each way two dice can make the number. */}
                  <text y=".48" className="sfb-dots">
                    {'•'.repeat(6 - Math.abs(7 - token))}
                  </text>
                </g>
              )}
              {hex === robber && (
                <path
                  className="sfb-robber"
                  transform={token ? 'translate(.5 .1)' : 'translate(0 .1)'}
                  d="M-.2.35C-.2.1-.13 0-.08-.06a.17.17 0 1 1 .16 0C.13 0 .2.1.2.35z"
                />
              )}
            </g>
          );
        })}

        {roads.map((seat, edge) => {
          if (seat === null) return null;
          const [a, b] = (edges[edge]?.ends ?? [0, 0]).map(at) as [
            { x: number; y: number },
            { x: number; y: number },
          ];
          const inset = (from: typeof a, to: typeof a) => ({
            x: from.x + (to.x - from.x) * 0.18,
            y: from.y + (to.y - from.y) * 0.18,
          });
          const from = inset(a, b);
          const to = inset(b, a);
          const line = { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: an edge's number is its identity
            <g key={edge} className="sfb-road">
              <line {...line} stroke="#1c1c1c" strokeWidth=".22" />
              <line {...line} stroke={colorOf(seat)} strokeWidth=".14" />
            </g>
          );
        })}

        {buildings.map((building, corner) => {
          if (!building) return null;
          const { x, y } = at(corner);
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: a corner's number is its identity
              key={corner}
              className="sfb-building"
              transform={`translate(${x} ${y})`}
              fill={colorOf(building.seat)}
              d={
                building.isCity
                  ? 'M-.3.22V-.06H-.04V-.2L.13-.37.3-.2V.22z'
                  : 'M-.18.18V-.05L0-.23.18-.05V.18z'
              }
            />
          );
        })}
      </svg>

      {spots?.places.map((place) => {
        const { x, y } = positionOf(spots.piece, place);
        return (
          <button
            key={place}
            type="button"
            className="sfb-spot"
            aria-label={describe(spots.piece, place)}
            style={{
              left: `${((x - left) / width) * 100}%`,
              top: `${((y - top) / height) * 100}%`,
            }}
            onClick={() => onPick(place)}
          />
        );
      })}
    </div>
  );
}
