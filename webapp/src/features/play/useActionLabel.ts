import { useTranslation } from 'react-i18next';
import { tileAt, wayTowards } from '../../game/grid';
import { activeExplorer } from '../../game/selectors';
import type { Action } from '../../protocol/Action';
import type { GameView } from '../../protocol/GameView';
import type { Cell } from '../../protocol/Cell';

/** Names an action in words, for the buttons: "Avancer : bassin, est". */
export function useActionLabel(view: GameView) {
  const { t } = useTranslation();
  const from = activeExplorer(view)?.pos;
  const room = (at: Cell) => {
    const feature = tileAt(view.tiles, at)?.feature ?? 'gallery';
    const way = from ? wayTowards(from, at) : [];
    const alone = way.length === 1 && way[0].steps === 1;
    return [
      t(`feature.${feature}.name`),
      ...way.map(({ dir, steps }) => (alone ? '' : `${steps} `) + t(`side.${dir}`)),
    ].join(', ');
  };
  return (action: Action): string => {
    switch (action.type) {
      case 'move':
        return t('action.move', { room: room(action.to) });
      case 'run':
        return t('action.run', { room: room(action.to) });
      case 'clear':
        return t('action.clear', { room: room(action.at) });
      case 'rescue':
        return t('action.rescue', {
          name: view.explorers.find(({ seat }) => seat === action.seat)?.name,
        });
      default:
        return t(`action.${action.type}`);
    }
  };
}
