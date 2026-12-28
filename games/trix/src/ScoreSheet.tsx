import { namesOf } from './contracts.ts';
import type { Deal } from './index.ts';

/** Points with a plus or a real minus sign. */
export const signed = (points: number) =>
  points > 0 ? `+${points}` : String(points).replace('-', '−');

/** Every deal so far, with the latest on top. */
export function ScoreSheet({
  deals,
  totals,
  seat,
  players,
}: {
  deals: Deal[];
  totals: number[];
  seat: number;
  players: string[];
}) {
  return (
    <div className="trix-sheet">
      <table aria-label="Scores">
        <thead>
          <tr>
            <th>Deal</th>
            {players.map((name, player) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: players are known by their seat
              <th key={player}>{player === seat ? 'You' : name}</th>
            ))}
          </tr>
          <tr className="trix-totals">
            <th scope="row">Total</th>
            {totals.map((total, player) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: players are known by their seat
              <td key={player}>{signed(total)}</td>
            ))}
          </tr>
        </thead>
        <tbody>
          {deals
            .map((deal, number) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: finished deals stay in this order
              <tr key={number}>
                <th scope="row">
                  {namesOf(deal.contracts)}
                  <small>
                    {deal.owner === seat ? 'Your kingdom' : `${players[deal.owner]}'s kingdom`}
                  </small>
                </th>
                {deal.points.map((points, player) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: players are known by their seat
                  <td key={player} className={points < 0 ? 'trix-minus' : undefined}>
                    {signed(points)}
                  </td>
                ))}
              </tr>
            ))
            .reverse()}
        </tbody>
      </table>
      {deals.length === 0 && <p>No deal is finished yet.</p>}
    </div>
  );
}
