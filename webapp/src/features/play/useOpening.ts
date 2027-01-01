import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';

/** Long enough for the last of six pawns to be on its tile. */
const SETTING = 2600;

/** Before the first round, the pieces are put on the table under the eyes of everybody. */
export function useOpening() {
  const setting = useGame((state) => state.opening);
  const skip = useGame((state) => state.endOpening);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!setting || !shown) return;
    const timer = setTimeout(skip, SETTING);
    return () => clearTimeout(timer);
  }, [setting, shown, skip]);
  return { setting, skip, onShown: () => setShown(true) };
}
