import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';

/** The lift falls, the board is set up in the dark, the explorers come round on it. */
export type Opening = 'falling' | 'landing' | 'waking';

/** Long enough for the last of six to be on their feet. */
const WAKING = 2600;

export function useOpening() {
  const playing = useGame((state) => state.opening);
  const skip = useGame((state) => state.endOpening);
  const [phase, setPhase] = useState<Opening>('falling');
  useEffect(() => {
    if (!playing || phase !== 'waking') return;
    const timer = setTimeout(skip, WAKING);
    return () => clearTimeout(timer);
  }, [playing, phase, skip]);
  return { opening: playing ? phase : null, goTo: setPhase, skip };
}
