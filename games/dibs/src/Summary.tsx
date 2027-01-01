import './board.css';
import type { Tally, View } from './index.ts';
import { completeIn } from './piles.ts';

const ROWS: { id: keyof Tally; name: string }[] = [
  { id: 'collected', name: 'Collected from others' },
  { id: 'paid', name: 'Paid to others' },
  { id: 'taken', name: 'Places taken' },
  { id: 'noWays', name: 'No ways played' },
];

/** How the match went, for the screen that says who won. */
export function Summary({ view, players }: { view: View; players: string[] }) {
  const { tally } = view;
  if (!tally) return null;
  const rows = [
    { name: 'Complete sets', counts: view.piles.map((piles) => completeIn(piles).length) },
    ...ROWS.map(({ id, name }) => ({ name, counts: tally.map((one) => one[id]) })),
  ];
  return (
    <div className="dibs-summary">
      <table>
        <thead>
          <tr>
            <td />
            {rows.map(({ name }) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {players.map((player, seat) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
            <tr key={seat}>
              <th scope="row">{player}</th>
              {rows.map(({ name, counts }) => {
                const count = counts[seat] ?? 0;
                const isMost = count > 0 && count === Math.max(...counts);
                return (
                  <td key={name} className={isMost ? 'dibs-most' : undefined}>
                    {count}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
