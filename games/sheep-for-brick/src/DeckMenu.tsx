import type { OptionControlProps, OptionData } from '@vibey/engine';
import { type ReactNode, useId, useState } from 'react';
import { CARDS } from './cardNames.ts';
import { mapFrom } from './custom.ts';
import {
  ALL_CARDS,
  type Card,
  CUSTOM_CARDS,
  type CustomCard,
  type DeckChoice,
  deckFrom,
  deckSize,
  isCustom,
  MOST_OF_A_CARD,
  ORIGINAL_CARDS,
  parseDeck,
  USUAL_DECK,
} from './deck.ts';
import './deck-menu.css';

/** The database changes the order of what it stores, so compare them in our own order. */
const asText = (choice: unknown) => JSON.stringify(parseDeck(choice));

/** Which development cards are in the deck, and how many. */
export function DeckMenu(props: OptionControlProps) {
  const { options, canEdit, disabled, library } = props;
  const value = props.value as unknown as DeckChoice;
  const { custom, on, counts } = value;
  const deck = deckFrom(value, mapFrom(options).deck);
  const total = deckSize(deck);
  // Someone editing a saved deck came for the numbers.
  const [isOpen, setIsOpen] = useState(!library);
  /** The saved deck they picked, as two can be the same. */
  const [pickedId, setPickedId] = useState<string>();
  /** The saved deck they started from, which they can save their changes to. */
  const [baseId, setBaseId] = useState<string>();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const id = useId();

  if (!canEdit) {
    return (
      <div className="deck-menu">
        <Total deck={deck} />
        <ul className="deck-list">
          {ALL_CARDS.filter((card) => deck[card] > 0).map((card) => (
            <li key={card} title={CARDS[card].effect}>
              {CARDS[card].name} <strong>{deck[card]}</strong>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const change = (part: Partial<DeckChoice>) =>
    props.onChange({ ...value, ...part } as DeckChoice & OptionData);
  const without = (...cards: Card[]) =>
    Object.fromEntries(
      Object.entries(counts).filter(([card]) => !cards.includes(card as Card)),
    ) as DeckChoice['counts'];
  const switchCard = (card: CustomCard) =>
    change({
      on: on.includes(card) ? on.filter((other) => other !== card) : [...on, card],
      counts: without(card),
    });
  function setCount(card: Card, wanted: number) {
    const count = Math.max(0, Math.min(MOST_OF_A_CARD, Math.round(wanted) || 0));
    if (count === deck[card]) return;
    if (!isCustom(card)) change({ counts: { ...counts, [card]: count } });
    else if (count === 0) switchCard(card);
    else {
      change({
        on: on.includes(card) ? on : [...on, card],
        counts: { ...counts, [card]: count },
      });
    }
  }

  const current = asText(value);
  const isOriginal = current === asText(USUAL_DECK);
  const presets = library?.presets ?? [];
  const same = presets.filter((preset) => !isOriginal && asText(preset.value) === current);
  const saved = same.find((preset) => preset.id === pickedId) ?? same[0];
  const nextBase = isOriginal ? undefined : (saved?.id ?? baseId);
  if (nextBase !== baseId) setBaseId(nextBase);
  const base = presets.find((preset) => preset.id === nextBase);
  function pick(picked: string) {
    setPickedId(picked);
    const preset = presets.find((one) => one.id === picked);
    if (preset) props.onChange(preset.value);
    else if (picked === 'original') change(USUAL_DECK);
  }
  function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setProblem('Enter a name first.');
      return;
    }
    library?.onSave(trimmed, props.value);
    setName('');
  }

  const rows = (cards: readonly Card[]) =>
    cards.map((card) => (
      <CountRow
        key={card}
        card={card}
        count={deck[card]}
        share={total > 0 ? deck[card] / total : 0}
        about={
          deck[card] === 0 && isCustom(card)
            ? 'Not in the deck'
            : counts[card] !== undefined
              ? 'Set by hand'
              : card === 'knight' || card === 'point'
                ? 'Automatic'
                : 'Usual number'
        }
        disabled={disabled}
        onChange={(count) => setCount(card, count)}
      />
    ));

  return (
    <div className="deck-menu">
      <div className="deck-row">
        <div>
          <strong id={`${id}-custom`}>Custom cards</strong>
          <small>Cards of our own. 3 to 5 kinds at a time works best.</small>
        </div>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-labelledby={`${id}-custom`}
          aria-checked={custom}
          disabled={disabled}
          onClick={() => change({ custom: !custom })}
        />
      </div>
      {custom && (
        <ul className="deck-cards">
          {CUSTOM_CARDS.map((card) => (
            <li key={card} className="deck-row">
              <div>
                <strong>{CARDS[card].name}</strong>
                <small>{CARDS[card].effect}</small>
              </div>
              <button
                type="button"
                role="switch"
                className="switch"
                aria-label={CARDS[card].name}
                aria-checked={on.includes(card)}
                disabled={disabled}
                onClick={() => switchCard(card)}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="deck-row">
        <Total deck={deck} />
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? 'Hide advanced' : 'Advanced'}
        </button>
      </div>
      {isOpen && (
        <section aria-label="Advanced deck" className="deck-advanced">
          {library && (
            <>
              <div className="deck-row">
                <label htmlFor={`${id}-saved`}>
                  <strong>Deck</strong>
                </label>
                <select
                  id={`${id}-saved`}
                  value={isOriginal ? 'original' : (saved?.id ?? 'changed')}
                  disabled={disabled}
                  onChange={({ target }) => pick(target.value)}
                >
                  {!isOriginal && !saved && (
                    <option value="changed">{base ? `${base.name} (changed)` : 'Not saved'}</option>
                  )}
                  <option value="original">Original</option>
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                {base && !saved && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setPickedId(base.id);
                      library.onSave(base.name, props.value);
                    }}
                  >
                    Save changes
                  </button>
                )}
                {saved && (
                  <button
                    type="button"
                    className="quiet"
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm(`Delete the deck "${saved.name}"?`))
                        library.onRemove(saved.id);
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
              <form
                className="deck-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <label htmlFor={`${id}-name`}>
                  <strong>Save this deck</strong>
                  <small>Under a new name, to use it in any room.</small>
                </label>
                <input
                  id={`${id}-name`}
                  value={name}
                  maxLength={40}
                  placeholder="Name"
                  aria-describedby={`${id}-problem`}
                  onChange={({ target }) => {
                    setName(target.value);
                    setProblem('');
                  }}
                />
                <button type="submit" disabled={disabled}>
                  Save
                </button>
                <span id={`${id}-problem`} aria-live="polite" className="deck-problem">
                  {problem}
                </span>
              </form>
            </>
          )}
          <h4>Original cards</h4>
          <ul className="deck-cards">{rows(ORIGINAL_CARDS)}</ul>
          {(counts.knight !== undefined || counts.point !== undefined) && (
            <button
              type="button"
              className="quiet"
              disabled={disabled}
              onClick={() => change({ counts: without('knight', 'point') })}
            >
              Set knights and victory points automatically
            </button>
          )}
          {custom && (
            <>
              <h4>Custom cards</h4>
              <ul className="deck-cards">{rows(CUSTOM_CARDS)}</ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function Total({ deck }: { deck: Record<Card, number> }): ReactNode {
  const total = deckSize(deck);
  const ours = CUSTOM_CARDS.reduce((sum, card) => sum + deck[card], 0);
  return (
    <div aria-live="polite">
      <strong>{total} cards</strong>
      <small>
        {total === 0
          ? 'Nobody can buy development cards.'
          : `${deck.knight} knights, ${deck.point} victory points, ${ours} custom`}
      </small>
    </div>
  );
}

function CountRow({
  card,
  count,
  share,
  about,
  disabled,
  onChange,
}: {
  card: Card;
  count: number;
  share: number;
  about: string;
  disabled: boolean;
  onChange: (count: number) => void;
}) {
  const { name } = CARDS[card];
  return (
    <li className="deck-row">
      <div>
        <strong>{name}</strong>
        <small>{about}</small>
      </div>
      <span className="stepper">
        <button
          type="button"
          aria-label={`${name}: fewer`}
          disabled={disabled || count === 0}
          onClick={() => onChange(count - 1)}
        >
          −
        </button>
        {/* Starts again whenever the number changes, and only counts once it is finished. */}
        <input
          key={count}
          type="number"
          min={0}
          max={MOST_OF_A_CARD}
          defaultValue={count}
          aria-label={name}
          disabled={disabled}
          onBlur={({ target }) => {
            onChange(Number(target.value));
            target.value = String(count);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        <button
          type="button"
          aria-label={`${name}: more`}
          disabled={disabled || count === MOST_OF_A_CARD}
          onClick={() => onChange(count + 1)}
        >
          +
        </button>
      </span>
      <span className="deck-share">{Math.round(share * 100)}%</span>
    </li>
  );
}
