import { Icon } from './art.tsx';
import { DevelopmentFace } from './CardFace.tsx';
import type { View } from './index.ts';
import { RESOURCES } from './map.ts';

/** What anyone can still get from the bank. */
export function Bank({ view }: { view: View }) {
  return (
    <section aria-label="Bank" className="sfb-supply">
      <h3>Bank</h3>
      <ul>
        {RESOURCES.map((resource) => (
          <li
            key={resource}
            title={`${resource} left`}
            className={view.bank[resource] === 0 ? 'sfb-gone' : undefined}
          >
            <Icon resource={resource} />
            <span className="sfb-words">{resource}: </span>
            {view.bank[resource]}
          </li>
        ))}
        <li title="Development cards left" className={view.deckLeft === 0 ? 'sfb-gone' : undefined}>
          <DevelopmentFace card="knight" />
          <span className="sfb-words">development cards: </span>
          {view.deckLeft}
        </li>
      </ul>
    </section>
  );
}
