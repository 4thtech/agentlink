// A sheet that opens in place of the page (aria-modal) puts focus on its first control; when its
// content changes (`step`) and focus is not inside it any more, on the first control again.
import { useEffect, useRef, type RefObject } from 'react';

export function useSheetFocus(step: string): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const box = ref.current;
    if (box === null || box.contains(document.activeElement)) return;
    box.querySelector<HTMLElement>('input,textarea,button,a[href]')?.focus();
  }, [step]);
  return ref;
}
