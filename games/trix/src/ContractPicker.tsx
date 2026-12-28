import { useState } from 'react';
import { ABOUT, type Contract, isNegative, namesOf } from './contracts.ts';

/** The owner picks one contract, or any of the negative ones together, and then confirms. */
export function ContractPicker({
  choices,
  disabled,
  onAnnounce,
}: {
  choices: Contract[];
  disabled: boolean;
  onAnnounce: (contracts: Contract[]) => void;
}) {
  const [chosen, setChosen] = useState<Contract[]>([]);
  function toggle(contract: Contract) {
    if (chosen.includes(contract)) setChosen(chosen.filter((one) => one !== contract));
    else if (!isNegative(contract)) setChosen([contract]);
    else {
      const together = [...chosen.filter(isNegative), contract];
      setChosen(choices.filter((one) => together.includes(one)));
    }
  }
  const canPickSeveral = choices.filter(isNegative).length > 1;
  return (
    <fieldset className="trix-choices">
      <legend>
        Choose a contract
        {canPickSeveral && <small> You can play the losing ones together.</small>}
      </legend>
      {choices.map((contract) => (
        <button
          key={contract}
          type="button"
          className="trix-choice"
          aria-pressed={chosen.includes(contract)}
          onClick={() => toggle(contract)}
        >
          {ABOUT[contract].name}
          <small>{ABOUT[contract].about}</small>
        </button>
      ))}
      <button
        type="button"
        className="trix-announce"
        disabled={disabled || chosen.length === 0}
        onClick={() => onAnnounce(chosen)}
      >
        {chosen.length > 0 ? `Play ${namesOf(chosen)}` : 'Play'}
      </button>
    </fieldset>
  );
}
