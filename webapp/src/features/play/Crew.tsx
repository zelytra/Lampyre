import { useTranslation } from 'react-i18next';
import { tileAt } from '../../game/grid';
import type { Explorer } from '../../protocol/Explorer';
import type { GameView } from '../../protocol/GameView';
import type { Lobby } from '../../protocol/Lobby';
import { RoleBadge } from '../../shared/RoleBadge';
import styles from './Side.module.css';
import { useExplorerName } from './useExplorerName';

interface CrewProps {
  view: GameView;
  lobby: Lobby;
  you: number | null;
}

/** The team, in the order of the round: whoever opens it first. */
export function Crew({ view, lobby, you }: CrewProps) {
  const { t } = useTranslation();
  const nameOf = useExplorerName(view);
  const { first, seat: active } = view.turn;
  const order = [...view.explorers.slice(first), ...view.explorers.slice(0, first)];
  const stateOf = ({ status, pos, hidden }: Explorer) => {
    if (status === 'taken') return t('board.taken');
    if (tileAt(view.tiles, pos)?.feature === 'skylight') return t('board.out');
    if (status === 'down') return t('board.down');
    return hidden && t('board.concealed');
  };
  return (
    <section aria-labelledby="crew">
      <h2 id="crew">{t('board.crew')}</h2>
      <ol className={styles.crew}>
        {order.map((explorer) => {
          const { seat, player, name, role, breath, maxBreath, status } = explorer;
          const away = lobby.players.find((other) => other.seat === player)?.connected === false;
          const notes = [
            nameOf(seat) === name && t(`role.${role}.name`),
            player === you && t('lobby.you'),
            seat === first && t('board.first'),
            stateOf(explorer),
            away && t('lobby.away'),
          ];
          return (
            <li key={seat} aria-current={seat === active} data-status={status}>
              <RoleBadge role={role} />
              <span>
                <strong>{nameOf(seat)}</strong>
                <span className={styles.about}>{notes.filter(Boolean).join(', ')}</span>
              </span>
              <span
                className={styles.breath}
                role="img"
                aria-label={t('board.breath', { breath, max: maxBreath })}
              >
                {Array.from({ length: maxBreath }, (_, index) => (
                  <span key={index} data-left={index < breath} />
                ))}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
