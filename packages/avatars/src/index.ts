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

export const isAnimal = (value: unknown): value is Animal => ANIMALS.includes(value as Animal);

/**
 * A player's picture. Until they choose one they get an animal that depends on their id, so it
 * stays the same. Accounts from Discord hold the address of a photo, which isn't used.
 */
export function animalOf({ id, image }: { id: string; image?: string | null }): Animal {
  if (isAnimal(image)) return image;
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return ANIMALS[sum % ANIMALS.length] ?? 'sheep';
}
