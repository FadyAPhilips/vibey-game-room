import {
  type CreationKind,
  type GameOption,
  isCreation,
  type OptionValue as Value,
} from '@vibey/engine';
import type { Creation } from '@vibey/protocol';
import { Fragment } from 'react';
import type { OptionChoice } from '../api.ts';
import { DataOption } from './DataOption.tsx';

/** For games where the host can choose something they made. */
interface Made {
  gameId: string;
  kind: CreationKind | undefined;
  /** What the host has made. Undefined until it is loaded. */
  made: Creation[] | undefined;
}

/** The choices for a match. The host can change them, and everyone else can read them. */
export function GameSetup({ options, ...rest }: OptionListProps) {
  const sections = [...new Set(options.map(({ section }) => section))];
  return sections.map((section) => (
    <Fragment key={section ?? ''}>
      {section && <h3>{section}</h3>}
      <OptionList options={options.filter((option) => option.section === section)} {...rest} />
    </Fragment>
  ));
}

type OptionListProps = Made & {
  options: GameOption[];
  values: Record<string, Value>;
  canEdit: boolean;
  disabled: boolean;
  onChange: (id: string, value: OptionChoice) => void;
};

function OptionList({ options, values, canEdit, disabled, onChange, ...made }: OptionListProps) {
  return (
    <ul className="rows setup">
      {options.map((option) => (
        <li key={option.id} className={option.type === 'data' ? 'large' : undefined}>
          <div>
            <strong id={`option-${option.id}`}>{option.name}</strong>
            <small id={`about-${option.id}`}>{option.description}</small>
          </div>
          {option.type === 'data' ? (
            <DataOption
              gameId={made.gameId}
              option={option}
              options={values}
              canEdit={canEdit}
              disabled={disabled}
              onChange={(value) => onChange(option.id, value)}
            />
          ) : (
            <OptionValue
              option={option}
              value={values[option.id] ?? option.default}
              canEdit={canEdit}
              disabled={disabled}
              onChange={(value) => onChange(option.id, value)}
              {...made}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

type SmallOption = Exclude<GameOption, { type: 'data' }>;

function OptionValue({
  option,
  value,
  canEdit,
  disabled,
  onChange,
  gameId,
  kind,
  made = [],
}: Made & {
  option: SmallOption;
  value: Value;
  canEdit: boolean;
  disabled: boolean;
  onChange: (value: OptionChoice) => void;
}) {
  if (!canEdit) return <span className="value">{describe(option, value)}</span>;
  if (option.type === 'switch') {
    return (
      <button
        type="button"
        role="switch"
        className="switch"
        aria-labelledby={`option-${option.id}`}
        aria-describedby={`about-${option.id}`}
        aria-checked={value === true}
        disabled={disabled}
        onClick={() => onChange(value !== true)}
      />
    );
  }
  if (option.type === 'choice') {
    const current = isCreation(value) ? value : undefined;
    const isCurrent = ({ id, savedAt }: Creation) =>
      id === current?.id && savedAt === current.savedAt;
    const canUseMade = option.creations && kind;
    const select = (
      <select
        aria-labelledby={`option-${option.id}`}
        aria-describedby={`about-${option.id}`}
        value={current ? 'current' : Number(value)}
        disabled={disabled}
        onChange={({ target }) => {
          const creation = made.find(({ id }) => id === target.value);
          onChange(creation ? { creation: creation.id } : Number(target.value));
        }}
      >
        {option.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
        {canUseMade && (current || made.length > 0) && (
          <optgroup label={`My ${kind.name}s`}>
            {/* The room keeps its own copy, so this can be an older version or someone else's. */}
            {current && !made.some(isCurrent) && (
              <option value="current">
                {current.name}
                {made.some(({ id }) => id === current.id) && ' (before your changes)'}
              </option>
            )}
            {made.map((creation) => {
              const isFinished = kind.problems(creation.data).length === 0;
              return (
                <option
                  key={creation.id}
                  value={isCurrent(creation) ? 'current' : creation.id}
                  disabled={!isFinished}
                >
                  {creation.name}
                  {!isFinished && ' (not finished)'}
                </option>
              );
            })}
          </optgroup>
        )}
      </select>
    );
    if (!canUseMade) return select;
    return (
      <span className="choice">
        {select}
        {/* In a new tab, because leaving the room could hand it to another host. */}
        <a href={`/games/${gameId}/creations`} target="_blank" rel="noreferrer">
          Make, edit or share {kind.name}s
        </a>
      </span>
    );
  }
  const number = Number(value);
  return (
    <span className="stepper">
      <button
        type="button"
        aria-label={`${option.name}: fewer`}
        disabled={disabled || number <= option.min}
        onClick={() => onChange(number - 1)}
      >
        −
      </button>
      <output aria-labelledby={`option-${option.id}`}>{number}</output>
      <button
        type="button"
        aria-label={`${option.name}: more`}
        disabled={disabled || number >= option.max}
        onClick={() => onChange(number + 1)}
      >
        +
      </button>
    </span>
  );
}

function describe(option: SmallOption, value: Value) {
  if (isCreation(value)) return value.name;
  if (option.type === 'switch') return value ? 'On' : 'Off';
  if (option.type === 'number') return Number(value);
  return option.choices.find((choice) => choice.value === value)?.label;
}
