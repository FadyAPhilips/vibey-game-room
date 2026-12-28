import type { ReactNode } from 'react';
import { TopBar } from './TopBar.tsx';

/** A page about a room the player isn't in. */
export function Notice({ title, children }: { title: string | undefined; children: ReactNode }) {
  return (
    <>
      <TopBar back={{ to: '/', label: 'All games' }} title={title} />
      <main>{children}</main>
    </>
  );
}
