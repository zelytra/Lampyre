import { useTranslation } from 'react-i18next';
import type { GameView } from '../../protocol/GameView';
import type { Lobby } from '../../protocol/Lobby';
import { RoleBadge } from '../../shared/RoleBadge';
import styles from './Side.module.css';

interface CrewProps {
  view: GameView;
  lobby: Lobby;
  you: number | null;
}

export function Crew({ view, lobby, you }: CrewProps) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="crew">
      <h2 id="crew">{t('board.crew')}</h2>
      <ul className={styles.crew}>
        {view.explorers.map(({ seat, name, role, breath, maxBreath, status }) => {
          const away = lobby.players.find((player) => player.seat === seat)?.connected === false;
          const notes = [
            t(`role.${role}.name`),
            seat === you && t('lobby.you'),
            status === 'down' && t('board.down'),
            status === 'ascended' && t('board.ascended'),
            away && t('lobby.away'),
          ];
          return (
            <li key={seat} aria-current={seat === view.turn.seat} data-status={status}>
              <RoleBadge role={role} />
              <span>
                <strong>{name}</strong>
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
      </ul>
    </section>
  );
}
