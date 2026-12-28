import { randomInt } from 'node:crypto';

// No lookalikes such as 0/O or 1/l. Ten characters are too many to guess.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** For links that let someone in. */
export const newCode = () =>
  Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
