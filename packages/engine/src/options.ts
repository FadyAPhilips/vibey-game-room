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
  /** Anything larger. The game has its own control for it, and people can save what they chose. */
  | {
      type: 'data';
      /** What to call one that someone saved, such as "deck". */
      noun: string;
      default: OptionData;
      /** Turns whatever the browser sent into clean data, or undefined if it can't be read. */
      parse(input: unknown): OptionData | undefined;
      /** Fills in whatever follows from the other options, so that it stays the same once saved. */
      settle?(value: OptionData, options: Options): OptionData;
    }
);

/** Plain data, for options with a control of their own. */
export type OptionData = Record<string, unknown>;

/** A value for such an option that a player saved under a name, to use in any room. */
export interface Preset {
  id: string;
  name: string;
  value: OptionData;
}

/** What a game's control for such an option receives. */
export interface OptionControlProps<Value = OptionData> {
  value: Value;
  /** Everything chosen so far, as one option can depend on another. */
  options: Options;
  /** Only the host can change it, and everyone else can read it. */
  canEdit: boolean;
  disabled: boolean;
  onChange: (value: Value) => void;
  /** What this player saved for it. Left out where they are editing one of those. */
  library?: {
    presets: Preset[];
    /** Replaces the one with that name, if there is one. */
    onSave: (name: string, value: Value) => void;
    onRemove: (id: string) => void;
  };
}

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
export type OptionValue = boolean | number | Creation | OptionData;
export type Options = Record<string, OptionValue>;

/**
 * Reads a value from a player, or returns undefined if the option doesn't allow it. Creations are
 * not accepted, as the server has to look them up.
 */
export function readOption(option: GameOption, value: unknown): OptionValue | undefined {
  if (option.type === 'data') return option.parse(value);
  if (option.type === 'switch') return typeof value === 'boolean' ? value : undefined;
  if (option.type === 'choice') {
    return option.choices.find((choice) => choice.value === value)?.value;
  }
  const isAllowed = Number.isInteger(value) && option.min <= Number(value);
  return isAllowed && Number(value) <= option.max ? Number(value) : undefined;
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
      return [option.id, isMade ? value : (readOption(option, value) ?? option.default)];
    }),
  );
}
