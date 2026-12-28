/** Something the host can choose before a match. Each game lists its own. */
export type GameOption = {
  /** Used in saved rooms, so never change it once released. */
  id: string;
  name: string;
  description: string;
  /** A heading to list it under, with the others that have the same one. */
  section?: string;
} & (
  | { type: 'switch'; default: boolean }
  | { type: 'number'; default: number; min: number; max: number }
  | {
      type: 'choice';
      default: number;
      choices: { value: number; label: string }[];
      /** Whether the host can also choose something they made. The game must have `creations`. */
      creations?: boolean;
    }
);

/** Something a player made for a game, such as a map. Rooms keep a copy of the one they use. */
export interface Creation {
  id: string;
  name: string;
  /** What the game's `parse` returned. */
  data: unknown;
  /** When this version was saved. */
  savedAt: string;
}

export const isCreation = (value: unknown): value is Creation =>
  typeof value === 'object' && value !== null && 'savedAt' in value;

/** The chosen value of every option, by id. */
export type Options = Record<string, boolean | number | Creation>;

/** Checks a value from a player. Creations are not accepted, as the server has to look them up. */
export function isValidOption(option: GameOption, value: unknown): value is boolean | number {
  if (option.type === 'switch') return typeof value === 'boolean';
  if (option.type === 'choice') return option.choices.some((choice) => choice.value === value);
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= option.min &&
    value <= option.max
  );
}

/**
 * Fills in the default for anything not chosen, and for saved choices that are no longer valid
 * because the game has changed since.
 */
export function readOptions(options: GameOption[] = [], saved: Partial<Options> = {}): Options {
  return Object.fromEntries(
    options.map((option) => {
      const value = saved[option.id];
      const isMade = option.type === 'choice' && option.creations && isCreation(value);
      return [option.id, isMade || isValidOption(option, value) ? value : option.default];
    }),
  );
}
