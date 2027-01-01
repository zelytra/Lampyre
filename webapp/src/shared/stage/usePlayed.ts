import { createContext, useContext, useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../game/store';

/** All that moves in a picture, for whoever pauses it or takes it back. */
export const Reel = createContext<Set<Animation> | null>(null);

/** Plays `frames` again and again. Who wants no motion sees the moment that tells the most. */
export function usePlayed<Played extends HTMLElement = HTMLDivElement>(
  frames: Keyframe[],
  last: number,
  still: number,
) {
  const piece = useRef<Played>(null);
  const reel = useContext(Reel);
  useEffect(() => {
    // The tests have no animations.
    if (!piece.current || !('animate' in piece.current)) return;
    const playing = piece.current.animate(frames, { duration: last, iterations: Infinity });
    if (prefersReducedMotion()) {
      playing.pause();
      playing.currentTime = still;
    }
    reel?.add(playing);
    return () => {
      reel?.delete(playing);
      playing.cancel();
    };
    // A scene never changes: another one is another component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return piece;
}
