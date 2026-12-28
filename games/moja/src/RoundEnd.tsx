import { CardFace } from './art.tsx';
import { sorted } from './cards.ts';
import type { View } from './index.ts';

/** What everyone still held after a round, and where that leaves them. The fewest points come first. */
export function RoundEnd({ view, seat, players }: { view: View; seat: number; players: string[] }) {
  const { totals, roundOver, pointLimit, allHands, left } = view;
  const totalOf = (player: number) => totals[player] ?? 0;
  const order = players
    .map((_, player) => player)
    .filter((player) => !left.includes(player))
    .sort((a, b) => totalOf(a) - totalOf(b));
  return (
    <div className="moja-round">
      <table aria-label="Points">
        <thead>
          <tr>
            <th>Player</th>
            <th>Cards left</th>
            <th>Round</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {order.map((player) => (
            <tr key={player} className={totalOf(player) >= pointLimit ? 'moja-out' : undefined}>
              <th scope="row">{player === seat ? 'You' : players[player]}</th>
              <td>
                <span className="moja-cards">
                  {sorted(allHands?.[player] ?? []).map((card) => (
                    <CardFace key={card.id} card={card} view={view} />
                  ))}
                </span>
              </td>
              <td>+{roundOver?.points[player] ?? 0}</td>
              <td>
                <strong>{totalOf(player)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
