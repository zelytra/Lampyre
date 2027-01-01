import { useTranslation } from 'react-i18next';
import type { GameView } from '../../protocol/GameView';

/**
 * What an explorer is called: after their player, unless the player leads several. Then only the
 * role tells them apart, and the player is named too when there is more than one.
 */
export function useExplorerName({ explorers }: Pick<GameView, 'explorers'>) {
  const { t } = useTranslation();
  const players = new Set(explorers.map(({ player }) => player));
  return (seat: number): string => {
    const explorer = explorers.find((other) => other.seat === seat);
    if (!explorer) return '';
    const { player, name, role } = explorer;
    const several = explorers.filter((other) => other.player === player).length > 1;
    if (!several) return name;
    const title = t(`role.${role}.name`);
    return players.size > 1 ? `${title} (${name})` : title;
  };
}
