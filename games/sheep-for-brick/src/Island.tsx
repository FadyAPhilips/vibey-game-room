import { type CSSProperties, useId, useMemo, useState } from 'react';
import { colorOf, outlineOf, ResourceArt } from './art.tsx';
import type { Piece, View } from './index.ts';
import type { LogEntry } from './log.ts';
import { type Corner, centreOf, layOut, type Resource } from './map.ts';
import { City, FIGURES, Settlement } from './pieces.tsx';
import { hasRolled } from './roll.ts';
import { Scene } from './scenery.tsx';

// The map uses a whole-number grid. These turn it into regular hexes with sides of length 1.
const X = Math.sqrt(3) / 2;
const Y = 0.5;
const toScreen = ({ x, y }: { x: number; y: number }) => ({ x: x * X, y: y * Y });

const HEX = 'M0-1 .866-.5V.5L0 1-.866.5V-.5z';
const MARGIN = 0.95;
/** The shore, from the sea inwards: the width of each band around the land, and its class. */
const SHORE = [
  [1.18, 'sfb-shallow'],
  [0.82, 'sfb-shallower'],
  [0.56, 'sfb-surf'],
  [0.38, 'sfb-beach'],
] as const;

/** The pieces that stand on a hex. Each has its own place there, so they can share one. */
type HexPiece = 'robber' | 'rogue' | 'merchant';
const HEX_PIECES: Record<HexPiece, { name: string; x: number; y: number }> = {
  robber: { name: 'The robber', x: 0.53, y: 0.1 },
  rogue: { name: 'The Rogue', x: -0.53, y: 0.1 },
  merchant: { name: 'The Merchant', x: 0.5, y: -0.38 },
};

const PIECES: Piece[] = ['road', 'settlement', 'city'];

/** Somewhere to build. */
export interface Site {
  piece: Piece;
  place: number;
}

/** The map with everything on it. Places in `spots` become buttons. */
export function Island({
  view,
  freshRoll,
  spots,
  onPick,
  quick,
}: {
  view: Pick<
    View,
    | 'hexes'
    | 'ports'
    | 'robber'
    | 'rogue'
    | 'merchant'
    | 'buildings'
    | 'roads'
    | 'roll'
    | 'phase'
    | 'rules'
  >;
  /** A roll that just happened, to show the cards on their way. */
  freshRoll: (LogEntry & { type: 'roll' }) | null;
  /**
   * `verb` is for spots that aren't for building or moving a piece. `first` is a hex or road that
   * was already chosen.
   */
  spots: {
    piece: Piece | HexPiece | 'hex';
    places: number[];
    verb?: string;
    first?: number | null;
  } | null;
  onPick: (place: number) => void;
  /**
   * Everything this player could build, to click on without choosing a piece first. `picked` was
   * clicked once, and shows how it would look.
   */
  quick?: {
    seat: number;
    places: Record<Piece, number[]>;
    picked: Site | null;
    onPick: (site: Site) => void;
  } | null;
}) {
  const { hexes, ports, robber, rogue, merchant, buildings, roads, roll, phase, rules } = view;
  const { corners, edges } = useMemo(() => layOut(hexes), [hexes]);
  const hexShape = useId();
  const points = corners.map(toScreen);
  const at = (corner: number) => points[corner] as { x: number; y: number };
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const left = Math.min(...xs) - MARGIN;
  const top = Math.min(...ys) - MARGIN;
  const width = Math.max(...xs) + MARGIN - left;
  const height = Math.max(...ys) + MARGIN - top;

  const land = hexes
    .map((hex) => {
      const { x, y } = toScreen(centreOf(hex));
      return `M${x} ${y - 1}l.866.5v1l-.866.5-.866-.5v-1z`;
    })
    .join('');

  const middleOf = (edge: number) => {
    const [a, b] = (edges[edge]?.ends ?? [0, 0]).map(at) as [
      { x: number; y: number },
      { x: number; y: number },
    ];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const middleOfHex = (hex: number) => toScreen(centreOf(hexes[hex] ?? { q: 0, r: 0 }));
  /** Beside the number, so both can be read. */
  const standsAt = (piece: HexPiece, hex: number) => {
    const { x, y } = middleOfHex(hex);
    // Without a number the robber has the middle to itself.
    const isAlone = piece === 'robber' && !hexes[hex]?.token && !hexes[hex]?.isHidden;
    return { x: x + (isAlone ? 0 : HEX_PIECES[piece].x), y: y + HEX_PIECES[piece].y };
  };
  const standing = Object.entries({ robber, rogue, merchant }).flatMap(([piece, hex]) =>
    typeof hex === 'number' ? [{ piece: piece as HexPiece, hex }] : [],
  );
  // The hexes that pay stay marked until the turn ends. A knight can be played before rolling.
  const rolled = roll && hasRolled(phase) ? roll.dice[0] + roll.dice[1] : null;
  const matching =
    roll?.hexes ?? hexes.flatMap(({ token }, hex) => (token === rolled ? [hex] : []));
  const paying = rolled === null ? [] : matching;
  // The Rogue may have moved on since the roll.
  const isBlocked = (hex: number) => (roll?.blocked ? roll.blocked.includes(hex) : hex === robber);
  const cards = paying
    .filter((hex) => freshRoll && !isBlocked(hex))
    .flatMap((hex) =>
      corners.flatMap((corner, i) => {
        const terrain = hexes[hex]?.terrain;
        const seat = buildings[i]?.seat;
        if (
          !corner.hexes.includes(hex) ||
          !terrain ||
          terrain === 'desert' ||
          terrain === 'unknown'
        ) {
          return [];
        }
        // The bank can be out of cards.
        if (seat === undefined || !freshRoll?.gains[seat]?.[terrain]) return [];
        return [{ key: `${freshRoll.id} ${hex} ${i}`, terrain, from: middleOfHex(hex), to: at(i) }];
      }),
    );
  const describeHex = (hex: number) => {
    const { terrain, token, isHidden } = hexes[hex] ?? {};
    if (terrain === 'unknown') return 'unexplored';
    if (isHidden) return `${terrain} with a hidden number`;
    return token ? `${terrain} ${token}` : terrain;
  };
  const describeCorner = (corner: Corner | undefined) =>
    corner?.hexes.map(describeHex).join(', ') ?? '';
  type Spot = Piece | HexPiece | 'hex';
  const isHexPiece = (piece: Spot): piece is HexPiece => piece in HEX_PIECES;
  const positionOf = (piece: Spot, place: number) => {
    if (piece === 'hex') {
      // Around its number.
      const { x, y } = middleOfHex(place);
      return { x, y: y + 0.24 };
    }
    if (isHexPiece(piece)) return standsAt(piece, place);
    return piece === 'road' ? middleOf(place) : at(place);
  };
  const describe = (piece: Spot, place: number, verb = `Build ${piece}`) => {
    if (piece === 'hex') return `${verb} ${describeHex(place)}`;
    if (isHexPiece(piece))
      return `Move ${HEX_PIECES[piece].name.replace('The', 'the')} to ${describeHex(place)}`;
    return piece === 'road'
      ? `${verb} between ${edges[place]?.ends.map((end) => describeCorner(corners[end])).join(' and ')}`
      : `${verb} at ${describeCorner(corners[place])}`;
  };

  const roadLine = (edge: number) => {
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
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
  };
  const drawRoad = (seat: number, edge: number) => (
    <>
      <line {...roadLine(edge)} stroke={outlineOf(seat)} strokeWidth=".2" />
      <line {...roadLine(edge)} stroke={colorOf(seat)} strokeWidth=".145" />
    </>
  );
  const styleAt = ({ x, y }: { x: number; y: number }) => ({
    left: `${((x - left) / width) * 100}%`,
    top: `${((y - top) / height) * 100}%`,
  });
  const picked = quick?.picked;

  return (
    <div
      className="sfb-island"
      style={
        {
          '--ratio': width / height,
          '--least': `${width * 1.9}rem`,
          '--spot': `${Math.min(5, 62 / width)}%`,
        } as CSSProperties
      }
    >
      <svg viewBox={`${left} ${top} ${width} ${height}`} role="img" aria-label="The island">
        <clipPath id={hexShape}>
          <path d={HEX} />
        </clipPath>
        {SHORE.map(([size, name]) => (
          <path key={name} d={land} className={name} strokeWidth={size} />
        ))}
        {ports.map(({ edge, resource }) => {
          const middle = middleOf(edge);
          const inland = toScreen(centreOf(hexes[edges[edge]?.hexes[0] ?? 0] ?? { q: 0, r: 0 }));
          const x = middle.x + (middle.x - inland.x) * 0.62;
          const y = middle.y + (middle.y - inland.y) * 0.62;
          return (
            <g key={edge}>
              {edges[edge]?.ends.map((end) => (
                <line key={end} x1={x} y1={y} x2={at(end).x} y2={at(end).y} className="sfb-pier" />
              ))}
              <g transform={`translate(${x} ${y})`} className="sfb-port">
                <path d="M-.36.2h.72q-.06.2-.2.2h-.32q-.14 0-.2-.2z" className="sfb-hull" />
                <path d="M-.32.15Q-.38-.2-.26-.4H.26Q.38-.2.32.15z" />
                {resource && (
                  <g transform="translate(-.15 -.4) scale(.03)">
                    <ResourceArt resource={resource} />
                  </g>
                )}
                <text y={resource ? 0.1 : -0.04} className="sfb-port-rate">
                  {resource ? '2:1' : '3:1'}
                </text>
              </g>
            </g>
          );
        })}

        {hexes.map(({ q, r, terrain, token, isHidden }) => {
          const { x, y } = toScreen(centreOf({ q, r }));
          const isRed = token === 6 || token === 8;
          return (
            <g key={`${q},${r}`} transform={`translate(${x} ${y})`}>
              <g clipPath={`url(#${hexShape})`}>
                <g transform="scale(.01)">
                  <Scene terrain={terrain} />
                </g>
              </g>
              <path d={HEX} className="sfb-hex" />
              {terrain === 'unknown' && (
                <text y=".24" className="sfb-unknown">
                  ?
                </text>
              )}
              {isHidden && terrain !== 'unknown' && (
                <g className="sfb-token">
                  <circle cy=".24" r=".31" />
                  <text y=".35">?</text>
                </g>
              )}
              {token && (
                // With these rules numbers appear and move, so a new one gets its own entrance.
                <g
                  key={token}
                  className={[
                    'sfb-token',
                    isRed && 'sfb-red',
                    (rules?.chaos || rules?.fog) && 'sfb-new',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <circle cy=".24" r=".31" />
                  <text y=".32">{token}</text>
                  {/* One dot for each way two dice can make the number. */}
                  <text y=".48" className="sfb-dots">
                    {'•'.repeat(6 - Math.abs(7 - token))}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {paying.map((hex) => {
          const { x, y } = middleOfHex(hex);
          return (
            <path
              key={`${freshRoll?.id} ${hex}`}
              d={HEX}
              transform={`translate(${x} ${y})`}
              className={isBlocked(hex) ? 'sfb-paying sfb-blocked' : 'sfb-paying'}
            />
          );
        })}
        {standing.map(({ piece, hex }) => {
          const { x, y } = standsAt(piece, hex);
          return (
            <g
              key={piece}
              className={`sfb-figure sfb-${piece}`}
              style={{ transform: `translate(${x}px, ${y}px)` }}
            >
              <title>{HEX_PIECES[piece].name}</title>
              <g transform="scale(.01)">{FIGURES[piece]}</g>
            </g>
          );
        })}

        {roads.map((seat, edge) => {
          if (seat === null) return null;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: an edge's number is its identity
            <g key={edge} className="sfb-road">
              {drawRoad(seat, edge)}
            </g>
          );
        })}

        {buildings.map((building, corner) => {
          if (!building) return null;
          const { x, y } = at(corner);
          return (
            // A city is a new piece, so it gets its own entrance.
            // biome-ignore lint/suspicious/noArrayIndexKey: a corner's number is its identity
            <g key={`${corner} ${building.isCity}`} transform={`translate(${x} ${y})`}>
              <g className="sfb-building">
                <g transform="scale(.0105)">
                  {building.isCity ? (
                    <City seat={building.seat} />
                  ) : (
                    <Settlement seat={building.seat} />
                  )}
                </g>
              </g>
            </g>
          );
        })}

        {quick && picked && (
          <g className="sfb-ghost">
            {picked.piece === 'road' ? (
              <g className="sfb-road">{drawRoad(quick.seat, picked.place)}</g>
            ) : (
              <g transform={`translate(${at(picked.place).x} ${at(picked.place).y}) scale(.0105)`}>
                {picked.piece === 'city' ? (
                  <City seat={quick.seat} />
                ) : (
                  <Settlement seat={quick.seat} />
                )}
              </g>
            )}
          </g>
        )}

        <Payout key={freshRoll?.id} cards={cards} />
      </svg>

      {quick &&
        PIECES.flatMap((piece) =>
          quick.places[piece].map((place) => {
            const isPicked = picked?.piece === piece && picked.place === place;
            return (
              <button
                key={`${piece} ${place}`}
                type="button"
                // The keyboard has the buttons below the board, instead of a stop at every place.
                tabIndex={-1}
                className={`sfb-spot sfb-quick ${isPicked ? 'sfb-picked' : `sfb-quick-${piece}`}`}
                aria-label={describe(piece, place)}
                aria-pressed={isPicked}
                style={styleAt(positionOf(piece, place))}
                onClick={() => quick.onPick({ piece, place })}
              >
                {isPicked && '✓'}
              </button>
            );
          }),
        )}

      {spots?.places.map((place) => {
        const style = {
          ...styleAt(positionOf(spots.piece, place)),
          '--ring': `${(0.84 / width) * 100}%`,
        };
        if (place === spots.first) {
          const shape = spots.piece === 'hex' ? 'sfb-spot sfb-ring' : 'sfb-spot';
          return <span key={place} className={`${shape} sfb-first`} style={style} />;
        }
        return (
          <button
            key={place}
            type="button"
            className={spots.piece === 'hex' ? 'sfb-spot sfb-ring' : 'sfb-spot'}
            aria-label={describe(spots.piece, place, spots.verb)}
            style={style}
            onClick={() => onPick(place)}
          />
        );
      })}
    </div>
  );
}

interface PaidCard {
  key: string;
  terrain: Resource;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/**
 * The cards a roll gave, on their way to the buildings. They are the ones from that moment: what
 * happens later in the turn, such as a new building beside the hex, must not send more.
 */
function Payout({ cards }: { cards: PaidCard[] }) {
  const [paid] = useState(cards);
  return paid.map(({ key, terrain, from, to }) => (
    <g key={key} transform={`translate(${from.x} ${from.y})`}>
      <g
        className="sfb-flying"
        style={{ '--x': `${to.x - from.x}px`, '--y': `${to.y - from.y}px` } as CSSProperties}
      >
        <circle r=".3" />
        <g transform="translate(-.2 -.2) scale(.04)">
          <ResourceArt resource={terrain} />
        </g>
      </g>
    </g>
  ));
}
