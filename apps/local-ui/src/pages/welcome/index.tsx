// Focus on a screen's title (b11 §28.4). The old Welcome screen (U3-g) was replaced by Get started and
// is gone; this hook stays, used by the first-run, restore and start-over screens.
import { useEffect, useRef, type RefObject } from 'react';

/** Focus moves to the screen's title when the screen opens (b11 §28.4 accessibility). */
export function useTitleFocus<T extends HTMLElement>(screen = ''): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [screen]);
  return ref;
}
