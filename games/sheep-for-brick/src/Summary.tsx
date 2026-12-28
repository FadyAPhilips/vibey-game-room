import type { ReactNode } from 'react';
import './board.css';
import type { View } from './index.ts';
import { Figure, NameTag, SignIcon } from './signs.tsx';
import { STATS } from './stats.ts';
import { Mark } from './TradePanel.tsx';

const ROWS: { id: (typeof STATS)[number]['id']; sign: ReactNode }[] = [
  { id: 'cards', sign: <SignIcon name="cards" /> },
  { id: 'trades', sign: <Mark name="swap" /> },
  { id: 'stolen', sign: <Figure name="robber" /> },
  { id: 'robbed', sign: <SignIcon name="cards" /> },
  { id: 'missed', sign: <Mark name="blocked" /> },
];

/** How the match went, for the screen that says who won. */
export function Summary({ view, players }: { view: View; players: string[] }) {
  if (!view.result) return null;
  const { rolled, stats } = view.result;
  const tallest = Math.max(1, ...(rolled ?? []));
  // Matches from before a stat existed don't have it.
  const rows = ROWS.filter(({ id }) => stats.every((stat) => stat[id] !== undefined));
  return (
    <div className="sfb-summary">
      {rolled && (
        <section aria-label="Dice rolled">
          <h3>Dice rolled</h3>
          <ol className="sfb-chart">
            {rolled.map((count, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: always the totals from 2 to 12
              <li key={i} title={`${i + 2}: rolled ${count} times`}>
                <span className="sfb-words">{`${i + 2}: rolled ${count} times`}</span>
                <span aria-hidden="true">{count}</span>
                <span className="sfb-column" style={{ height: `${(count / tallest) * 5}rem` }} />
                <strong className="sfb-total" aria-hidden="true">
                  {i + 2}
                </strong>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="sfb-table">
        <table>
          <thead>
            <tr>
              <td />
              {players.map((name, seat) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
                <th key={seat} scope="col">
                  <NameTag seat={seat}>{name}</NameTag>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, sign }) => {
              const counts = stats.map((stat) => stat[id] ?? 0);
              const most = Math.max(...counts);
              const isTied = counts.every((count) => count === most);
              return (
                <tr key={id}>
                  <th scope="row">
                    {sign} {STATS.find((stat) => stat.id === id)?.name}
                  </th>
                  {stats.map((stat, seat) => (
                    <td
                      // biome-ignore lint/suspicious/noArrayIndexKey: seats never move
                      key={seat}
                      className={!isTied && stat[id] === most ? 'sfb-most' : undefined}
                    >
                      {stat[id]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
