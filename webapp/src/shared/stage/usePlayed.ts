import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../game/store';

/** Plays `frames` again and again. Who wants no motion sees the moment that tells the most. */
export function usePlayed<Played extends HTMLElement = HTMLDivElement>(
  frames: Keyframe[],
  last: number,
  still: number,
) {
  const piece = useRef<Played>(null);
  useEffect(() => {
    // The tests have no animations.
    if (!piece.current || !('animate' in piece.current)) return;
    const playing = piece.current.animate(frames, { duration: last, iterations: Infinity });
    if (prefersReducedMotion()) {
      playing.pause();
      playing.currentTime = still;
    }
    return () => playing.cancel();
    // A scene never changes: another one is another component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return piece;
}
