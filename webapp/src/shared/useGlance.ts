import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';

/** Long enough to go across a handle, or from a handle to what it shows. */
const LINGER = 180;

export interface Glance<Key> {
  /** What is shown. Pinned, it stays until it is closed. */
  open: { key: Key; pinned: boolean } | null;
  close: () => void;
  /** For what shows `key` under the mouse, and for the thing shown, so that one can go onto it. */
  hover: (key: Key) => Hover;
  /** For the button that pins it: a finger has nothing else. */
  press: (key: Key) => { onClick: () => void; 'aria-expanded': boolean };
}

export interface Hover {
  onPointerEnter: (event: PointerEvent) => void;
  onPointerLeave: (event: PointerEvent) => void;
}

/** Something to have a look at, without leaving the board. */
export function useGlance<Key>(): Glance<Key> {
  const [open, setOpen] = useState<Glance<Key>['open']>(null);
  const timer = useRef(0);
  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(null);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const shown = open !== null;
  useEffect(() => {
    if (!shown) return;
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, close]);

  const soon = (next: Glance<Key>['open']) => (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen((now) => (now?.pinned ? now : next)), LINGER);
  };
  return {
    open,
    close,
    hover: (key) => ({ onPointerEnter: soon({ key, pinned: false }), onPointerLeave: soon(null) }),
    press: (key) => ({
      onClick: () => {
        window.clearTimeout(timer.current);
        setOpen({ key, pinned: true });
      },
      'aria-expanded': open?.key === key,
    }),
  };
}
