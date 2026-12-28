import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

const HOVER_MS = 150;
const HOLD_MS = 400;
/** Below this, there is no room above a card. */
const ROOM_ABOVE = 130;
/** Half as wide as it can get, and a little more, to keep it on the screen. */
const HALF_WIDTH = 145;

const cardAt = ({ target }: SyntheticEvent) =>
  (target as Element).closest<HTMLElement>('[data-about]');

/**
 * Explains a card when someone points at it, reaches it with the keyboard, holds it on a phone, or
 * taps one that can't be played. The handlers go around all the cards.
 */
export function useTip() {
  const [card, setCard] = useState<HTMLElement | null>(null);
  const timer = useRef<number>(undefined);
  /** Whether the current press was long enough to explain a card, so that it doesn't play it too. */
  const wasHeld = useRef(false);
  const isTouch = useRef(false);

  function hide() {
    clearTimeout(timer.current);
    setCard(null);
  }
  function showSoon(card: HTMLElement | null, delay: number, onShow?: () => void) {
    hide();
    if (!card) return;
    timer.current = window.setTimeout(() => {
      setCard(card);
      onShow?.();
    }, delay);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  // The card may have been played since.
  useEffect(() => {
    if (card && !card.isConnected) setCard(null);
  });

  const handlers = {
    onPointerOver(event: React.PointerEvent) {
      if (event.pointerType === 'mouse') showSoon(cardAt(event), HOVER_MS);
    },
    onPointerOut(event: React.PointerEvent) {
      if (event.pointerType === 'mouse') hide();
    },
    onPointerDown(event: React.PointerEvent) {
      hide();
      wasHeld.current = false;
      isTouch.current = event.pointerType !== 'mouse';
      if (!isTouch.current) return;
      showSoon(cardAt(event), HOLD_MS, () => {
        wasHeld.current = true;
      });
    },
    onPointerUp() {
      if (!wasHeld.current) clearTimeout(timer.current);
    },
    /** Such as when scrolling through the hand. */
    onPointerCancel: hide,
    onClickCapture(event: React.MouseEvent) {
      if (wasHeld.current) {
        wasHeld.current = false;
        event.stopPropagation();
        return;
      }
      const tapped = cardAt(event);
      const canPlay = tapped?.closest('button:not([aria-disabled="true"])');
      if (isTouch.current && tapped && !canPlay) setCard(tapped);
    },
    onFocus(event: React.FocusEvent) {
      if (event.target.matches(':focus-visible')) {
        setCard(event.target.querySelector<HTMLElement>('[data-about]'));
      }
    },
    onBlur: hide,
    onKeyDown(event: React.KeyboardEvent) {
      if (event.key === 'Escape') hide();
    },
  };
  return { card, handlers };
}

export function Tip({ card }: { card: HTMLElement }) {
  const { top, bottom, left, width } = card.getBoundingClientRect();
  const isBelow = top < ROOM_ABOVE;
  const edge = Math.min(HALF_WIDTH, window.innerWidth / 2);
  const middle = Math.max(edge, Math.min(left + width / 2, window.innerWidth - edge));
  return (
    <div
      role="tooltip"
      className={isBelow ? 'moja-tip moja-tip-below' : 'moja-tip'}
      style={{ left: middle, top: isBelow ? bottom : top }}
    >
      <strong>{card.dataset.name}</strong>
      {card.dataset.about}
    </div>
  );
}
