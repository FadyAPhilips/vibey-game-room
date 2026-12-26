import type { GameOption } from '@vibey/engine';

type Value = boolean | number;

/** The choices for a match. The host can change them, and everyone else can read them. */
export function GameSetup({
  options,
  values,
  canEdit,
  disabled,
  onChange,
}: {
  options: GameOption[];
  values: Record<string, Value>;
  canEdit: boolean;
  disabled: boolean;
  onChange: (id: string, value: Value) => void;
}) {
  return (
    <ul className="rows setup">
      {options.map((option) => (
        <li key={option.id}>
          <div>
            <strong id={`option-${option.id}`}>{option.name}</strong>
            <small id={`about-${option.id}`}>{option.description}</small>
          </div>
          <OptionValue
            option={option}
            value={values[option.id] ?? option.default}
            canEdit={canEdit}
            disabled={disabled}
            onChange={(value) => onChange(option.id, value)}
          />
        </li>
      ))}
    </ul>
  );
}

function OptionValue({
  option,
  value,
  canEdit,
  disabled,
  onChange,
}: {
  option: GameOption;
  value: Value;
  canEdit: boolean;
  disabled: boolean;
  onChange: (value: Value) => void;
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
    return (
      <select
        aria-labelledby={`option-${option.id}`}
        aria-describedby={`about-${option.id}`}
        value={Number(value)}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {option.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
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

function describe(option: GameOption, value: Value) {
  if (option.type === 'switch') return value ? 'On' : 'Off';
  if (option.type === 'number') return value;
  return option.choices.find((choice) => choice.value === value)?.label;
}
