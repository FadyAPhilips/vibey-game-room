import type { View } from './index.ts';

const PLACES = [
  'top left',
  'top middle',
  'top right',
  'middle left',
  'centre',
  'middle right',
  'bottom left',
  'bottom middle',
  'bottom right',
];

export const logLines = ({ marked, cells }: View, nameFor: (seat: number) => string) =>
  marked.map((cell, i) => ({
    id: i + 1,
    text: `${nameFor(cells[cell] as number)} marked the ${PLACES[cell]}.`,
  }));
