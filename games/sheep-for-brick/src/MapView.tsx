import { type ReactNode, useEffect, useRef, useState } from 'react';

const MOST_ZOOM = 4;
/** How far the mouse may slip during a click before it counts as dragging. */
const SLIP = 5;

interface Point {
  x: number;
  y: number;
}

/**
 * A window on the island. It zooms with the wheel, a pinch or the buttons, and moves by dragging.
 * It is an element that scrolls, so moving with a finger works by itself.
 */
export function MapView({ children, onMiss }: { children: ReactNode; onMiss: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const zoom = useRef(1);
  const [isMoved, setMoved] = useState(false);

  /** Zooms, and puts the place on the map that was at `from` at `to`. */
  function zoomTo(wanted: number, from: Point, to = from) {
    const box = scroller.current;
    const map = box?.firstElementChild;
    if (!box || !map) return;
    const before = map.getBoundingClientRect();
    const fit = Math.min(box.clientWidth, (box.clientHeight * before.width) / before.height);
    // Large maps start larger than the screen of a phone, and can be made to fit.
    const least = Math.min(1, (fit * zoom.current) / before.width);
    zoom.current = Math.min(MOST_ZOOM, Math.max(least, wanted));
    box.style.setProperty('--zoom', `${zoom.current}`);
    const after = map.getBoundingClientRect();
    const scale = after.width / before.width;
    box.scrollLeft += after.left + (from.x - before.left) * scale - to.x;
    box.scrollTop += after.top + (from.y - before.top) * scale - to.y;
    setMoved(Math.abs(zoom.current - 1) > 0.01);
  }
  function zoomBy(factor: number) {
    const box = scroller.current?.getBoundingClientRect();
    if (!box) return;
    zoomTo(zoom.current * factor, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
  }

  const latest = useRef({ zoomTo, onMiss });
  latest.current = { zoomTo, onMiss };
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const stop = new AbortController();
    const { signal } = stop;

    // React can't listen for these in a way that keeps the page itself from zooming.
    box.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        // A pinch on a touchpad arrives as a wheel with small steps and the control key.
        const speed = event.ctrlKey ? 0.01 : event.deltaMode === 1 ? 0.05 : 0.0015;
        const step = Math.max(-0.4, Math.min(0.4, -event.deltaY * speed));
        const at = { x: event.clientX, y: event.clientY };
        latest.current.zoomTo(zoom.current * Math.exp(step), at);
      },
      { passive: false, signal },
    );

    let pinch: { middle: Point; spread: number } | null = null;
    const pinchOf = ([a, b]: TouchList) =>
      a && b
        ? {
            middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
            spread: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
          }
        : null;
    const onTouch = (event: TouchEvent) => {
      const next = pinchOf(event.touches);
      if (next && event.cancelable) event.preventDefault();
      if (next && pinch) {
        const factor = next.spread / pinch.spread;
        latest.current.zoomTo(zoom.current * factor, pinch.middle, next.middle);
      }
      pinch = next;
    };
    box.addEventListener('touchstart', onTouch, { passive: false, signal });
    box.addEventListener('touchmove', onTouch, { passive: false, signal });
    box.addEventListener('touchend', onTouch, { signal });
    box.addEventListener('touchcancel', onTouch, { signal });

    let grabbed: (Point & { left: number; top: number }) | null = null;
    let isDragging = false;
    box.addEventListener(
      'pointerdown',
      (event) => {
        isDragging = false;
        if (event.pointerType === 'touch' || event.button !== 0) return;
        grabbed = {
          x: event.clientX,
          y: event.clientY,
          left: box.scrollLeft,
          top: box.scrollTop,
        };
      },
      { signal },
    );
    box.addEventListener(
      'pointermove',
      (event) => {
        if (!grabbed) return;
        // The button can be let go outside the window.
        if (event.buttons === 0) {
          grabbed = null;
          return;
        }
        const x = event.clientX - grabbed.x;
        const y = event.clientY - grabbed.y;
        if (!isDragging && Math.hypot(x, y) < SLIP) return;
        if (!isDragging) box.setPointerCapture(event.pointerId);
        isDragging = true;
        box.scrollLeft = grabbed.left - x;
        box.scrollTop = grabbed.top - y;
      },
      { signal },
    );
    for (const end of ['pointerup', 'pointercancel']) {
      box.addEventListener(
        end,
        () => {
          grabbed = null;
          // The click that ends a drag comes right after this.
          setTimeout(() => {
            isDragging = false;
          });
        },
        { signal },
      );
    }
    box.addEventListener(
      'click',
      (event) => {
        // Letting go after dragging must not build anything.
        if (isDragging) event.stopPropagation();
        else if (!(event.target as Element).closest('button')) latest.current.onMiss();
      },
      { capture: true, signal },
    );
    return () => stop.abort();
  }, []);

  return (
    <div className="sfb-map">
      <div ref={scroller} className="sfb-scroll">
        {children}
      </div>
      <fieldset className="sfb-zoom" aria-label="Map">
        <button
          type="button"
          className="sfb-zoom-button"
          aria-label="Zoom in"
          onClick={() => zoomBy(1.4)}
        >
          +
        </button>
        <button
          type="button"
          className="sfb-zoom-button"
          aria-label="Zoom out"
          onClick={() => zoomBy(1 / 1.4)}
        >
          −
        </button>
        {isMoved && (
          <button
            type="button"
            className="sfb-zoom-button sfb-reset"
            aria-label="Show the map as it was"
            onClick={() => zoomBy(1 / zoom.current)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
            </svg>
          </button>
        )}
      </fieldset>
    </div>
  );
}
