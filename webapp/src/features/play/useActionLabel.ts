import { useTranslation } from 'react-i18next';
import { sameCell, tileAt, wayTowards } from '../../game/grid';
import { activeExplorer, activeSeat } from '../../game/selectors';
import type { Action } from '../../protocol/Action';
import type { Cell } from '../../protocol/Cell';
import type { GameView } from '../../protocol/GameView';
import { useExplorerName } from './useExplorerName';

/** Names an action in words, for the buttons: "Avancer : bassin, est". */
export function useActionLabel(view: GameView) {
  const { t } = useTranslation();
  const nameOf = useExplorerName(view);
  const from = activeExplorer(view)?.pos;
  const way = (at: Cell) => {
    const steps = from ? wayTowards(from, at) : [];
    const next = steps.length === 1 && steps[0].steps === 1;
    return steps
      .map(({ dir, steps: count }) => (next ? '' : `${count} `) + t(`side.${dir}`))
      .join(', ');
  };
  const room = (at: Cell) =>
    [t(`feature.${tileAt(view.tiles, at)?.feature ?? 'gallery'}.name`), way(at)]
      .filter(Boolean)
      .join(', ');
  return (action: Action): string => {
    switch (action.type) {
      case 'move':
      case 'swim':
      case 'squeeze':
      case 'run':
      case 'sprint':
        return t(`action.${action.type}`, { room: room(action.to) });
      case 'surface':
        return from && sameCell(action.at, from)
          ? t('action.surfaceHere')
          : t('action.surface', { room: room(action.at) });
      case 'clear':
        return from && sameCell(action.at, from)
          ? t('action.clearHere')
          : t('action.clear', { room: room(action.at) });
      case 'heal':
        return action.seat === activeSeat(view)
          ? t('action.healSelf')
          : t('action.heal', { name: nameOf(action.seat) });
      case 'blast':
        return t('action.blast', { side: t(`side.${action.side}`) });
      case 'order':
        return t('action.order', { name: nameOf(action.seat) });
      case 'repel': {
        const at = view.prowlers.find(({ id }) => id === action.prowler)?.pos;
        return t('action.repel', { way: at ? way(at) : '' });
      }
      default:
        return t(`action.${action.type}`);
    }
  };
}
