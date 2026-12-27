/** The profile pictures players can choose from. Accounts save these names, so don't change them. */
export const ANIMALS = [
  'sheep',
  'fox',
  'bear',
  'owl',
  'cat',
  'frog',
  'rabbit',
  'pig',
  'panda',
  'penguin',
  'lion',
  'koala',
] as const;
export type Animal = (typeof ANIMALS)[number];

/** An uploaded photo, by its id. */
export type Photo = `photo:${string}`;
export type Picture = Animal | Photo;

export const isAnimal = (value: unknown): value is Animal => ANIMALS.includes(value as Animal);

const PHOTO = /^photo:([\w-]+)$/;
export const photoOf = (id: string): Photo => `photo:${id}`;
const isPhoto = (value: unknown): value is Photo => typeof value === 'string' && PHOTO.test(value);
/** Where the server keeps it. */
export const addressOf = (photo: Photo) => `/api/players/photos/${photo.match(PHOTO)?.[1]}`;

/**
 * A player's picture. Until they choose one they get an animal that depends on their id, so it
 * stays the same. Accounts from Discord hold the address of a photo, which isn't used.
 */
export function pictureOf({ id, image }: { id: string; image?: string | null }): Picture {
  if (isAnimal(image) || isPhoto(image)) return image;
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return ANIMALS[sum % ANIMALS.length] ?? 'sheep';
}
