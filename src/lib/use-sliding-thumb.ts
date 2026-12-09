'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/** How long the highlight takes to slide from one option to the next. */
export const THUMB_DURATION = 320;

/** The curve the slide follows. */
export const THUMB_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * How long a control's last position stays good for the one that replaces
 * it. The old control is unmounted in the same commit the new one mounts
 * in, so this only has to cover that; anything older is a different visit.
 */
const HAND_OFF_WINDOW = 1000;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Thumb extends Box {
  /** Milliseconds to reach this box from the last one; 0 jumps. */
  duration: number;
}

/**
 * Where each handed-off control's thumb was on screen when it went away, by
 * the name the control gave. Module state on purpose: it has to outlive the
 * component, which is the whole point.
 */
const handOffs = new Map<string, { box: Box; at: number }>();

/** Where the option marked `data-thumb={key}` sits inside the control. */
function measure(container: HTMLElement | null, key: string): Box | null {
  if (!container) return null;

  const option = [...container.querySelectorAll<HTMLElement>('[data-thumb]')].find(
    (element) => element.dataset.thumb === key,
  );
  // a control in a closed drawer has no size yet; it is placed once it does
  if (!option || option.offsetWidth === 0) return null;

  return {
    x: option.offsetLeft,
    y: option.offsetTop,
    width: option.offsetWidth,
    height: option.offsetHeight,
  };
}

function same(a: Box | null | undefined, b: Box): boolean {
  const close = (x: number, y: number) => Math.abs(x - y) < 1;
  return !!a && close(a.x, b.x) && close(a.y, b.y) && close(a.width, b.width) && close(a.height, b.height);
}

/**
 * A highlight that slides between the options of a segmented control instead
 * of jumping from one to the next.
 *
 * The control is `ref`, positioned, and each option carries `data-thumb` with
 * its key; the thumb is `thumbRef`, drawn behind them with `style`. Until it
 * has been measured `ready` is false, and the active option should paint its
 * own background, so the server's HTML and the first frame look the same.
 *
 * `handOff` names a control that is replaced by another as the result of
 * being used. The site's language switch is: the page in the other language
 * brings its own navbar. The old control records where its thumb is on
 * screen as it goes -- finished, halfway, or not yet moved if the page's
 * arrival kept the browser too busy to animate -- and the new one slides on
 * from there, so the slide is seen through however the navigation went.
 */
export function useSlidingThumb<T extends HTMLElement>(
  active: string,
  options?: { handOff?: string } | null,
) {
  const handOff = options?.handOff;
  const ref = useRef<T>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const placed = useRef(false);
  /** Where the thumb is going, which is not where it is while it slides. */
  const target = useRef<Box | null>(null);

  useLayoutEffect(() => {
    const to = measure(ref.current, active);
    if (!to) return;
    target.current = to;

    if (placed.current) {
      setThumb({ ...to, duration: THUMB_DURATION });
      return;
    }

    placed.current = true;

    const left = handOff ? handOffs.get(handOff) : undefined;
    const from =
      left && performance.now() - left.at < HAND_OFF_WINDOW && !same(left.box, to) ? left.box : null;

    if (!from) {
      setThumb({ ...to, duration: 0 });
      return;
    }

    // Drawn where the old control's thumb was, then sent on. Two frames: the
    // first paints the starting point, so the second has something to
    // transition from.
    setThumb({ ...from, duration: 0 });

    let moved = false;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        moved = true;
        setThumb({ ...to, duration: THUMB_DURATION });
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      // Strict Mode runs this twice on mount: the second run has to start over
      if (!moved) placed.current = false;
    };
  }, [active, handOff]);

  // On the way out: where the thumb is on screen right now, mid-slide if it
  // is sliding. Read off the element rather than the state, which already
  // says where the slide ends.
  useLayoutEffect(() => {
    if (!handOff) return;

    return () => {
      const container = ref.current;
      const element = thumbRef.current;
      // a hidden copy -- the phone drawer's, on a wide screen -- says nothing
      if (!container || !element || element.offsetWidth === 0) return;

      const outer = container.getBoundingClientRect();
      const inner = element.getBoundingClientRect();
      handOffs.set(handOff, {
        box: {
          x: inner.left - outer.left - container.clientLeft,
          y: inner.top - outer.top - container.clientTop,
          width: inner.width,
          height: inner.height,
        },
        at: performance.now(),
      });
    };
  }, [handOff]);

  // The options move under a thumb that has stopped -- the web font arrives,
  // a drawer opens, a label is renamed -- so it follows them, without
  // sliding. The observer also reports once on being attached, mid-slide as
  // often as not: comparing against the destination rather than the thumb
  // leaves a slide in progress alone.
  useEffect(() => {
    const container = ref.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      const box = measure(container, active);
      if (!box || same(target.current, box)) return;
      target.current = box;
      placed.current = true;
      setThumb({ ...box, duration: 0 });
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [active]);

  const style: CSSProperties | undefined = thumb
    ? {
        width: thumb.width,
        height: thumb.height,
        transform: `translate(${thumb.x}px, ${thumb.y}px)`,
        transitionProperty: thumb.duration ? 'transform, width, height' : 'none',
        transitionDuration: `${thumb.duration}ms`,
        transitionTimingFunction: THUMB_EASING,
      }
    : undefined;

  return { ref, thumbRef, style, ready: thumb !== null };
}
