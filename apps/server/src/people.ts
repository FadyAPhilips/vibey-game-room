import { pictureOf } from '@vibey/avatars';
import type { Person } from '@vibey/protocol';
import { user } from './db/schema.ts';

/** What to select about a player to show them to others. Never their email address. */
export const PERSON = { id: user.id, name: user.name, image: user.image };

export const toPerson = (row: { id: string; name: string; image: string | null }): Person => ({
  id: row.id,
  name: row.name,
  picture: pictureOf(row),
});
