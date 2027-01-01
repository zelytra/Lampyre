import { useTranslation } from 'react-i18next';
import { tileAt } from '../../game/grid';
import { activeSeat } from '../../game/selectors';
import type { Explorer } from '../../protocol/Explorer';
import type { GameView } from '../../protocol/GameView';
import type { Lobby } from '../../protocol/Lobby';
import { Icon } from '../../shared/Icon';
import { Lives } from '../../shared/Lives';
import { GlanceSheet } from '../../shared/GlanceSheet';
import { Pawn } from '../../shared/Pawn';
import { RoleCard } from '../../shared/RoleCard';
import { useGlance } from '../../shared/useGlance';
import styles from './Side.module.css';
import { useExplorerName } from './useExplorerName';

interface CrewProps {
  view: GameView;
  lobby: Lobby;
  you: number | null;
}

/** Beside the row it is about, and never out of the screen. */
function besideItsRow(sheet: HTMLDivElement | null) {
  const row = sheet?.parentElement?.querySelector('[aria-expanded="true"]');
  if (!sheet || !row) return;
  const lowest = window.innerHeight - sheet.offsetHeight - 12;
  const top = Math.min(row.getBoundingClientRect().top, lowest);
  sheet.style.setProperty('--top', `${Math.max(top, 12)}px`);
}

/**
 * The team, in the order of the round: whoever opens it first. The card of an explorer is shown
 * from their row.
 */
export function Crew({ view, lobby, you }: CrewProps) {
  const { t } = useTranslation();
  const nameOf = useExplorerName(view);
  const { first } = view.turn;
  const active = activeSeat(view);
  const glance = useGlance<number>();
  const seen = view.explorers.find(({ seat }) => seat === glance.open?.key);
  const order = [...view.explorers.slice(first), ...view.explorers.slice(0, first)];
  const stateOf = ({ status, pos, hidden }: Explorer) => {
    if (status === 'taken') return t('board.taken');
    if (status === 'diving') return t('board.diving');
    if (tileAt(view.tiles, pos)?.feature === 'skylight') return t('board.out');
    if (status === 'down') return t('board.down');
    return hidden && t('board.concealed');
  };
  return (
    <section aria-labelledby="crew">
      <h2 id="crew" className={styles.heading}>
        {t('board.crew')}
      </h2>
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
            <li
              key={seat}
              aria-current={seat === active}
              data-status={status}
              {...glance.hover(seat)}
            >
              <button
                type="button"
                className={styles.open}
                aria-label={t('board.sheet', { role: t(`role.${role}.name`) })}
                {...glance.press(seat)}
              />
              <Pawn role={role} className={styles.pawn} />
              <span>
                <strong>{nameOf(seat)}</strong>
                <span className={styles.about}>{notes.filter(Boolean).join(', ')}</span>
                {role === 'engineer' && (
                  <span className={styles.about}>
                    <Icon name="charge" /> {t('board.charges', { count: view.charges })}
                  </span>
                )}
                {role === 'scout' && (
                  <span className={styles.about}>
                    <Icon name="redraw" /> {t('board.redraws', { count: view.redraws })}
                  </span>
                )}
              </span>
              <Lives breath={breath} max={maxBreath} />
            </li>
          );
        })}
      </ol>
      {seen && glance.open && (
        <GlanceSheet
          key={seen.seat}
          ref={besideItsRow}
          label={t('board.sheet', { role: t(`role.${seen.role}.name`) })}
          pinned={glance.open.pinned}
          onClose={glance.close}
          className={styles.sheet}
          {...glance.hover(seen.seat)}
        >
          <RoleCard role={seen.role} />
        </GlanceSheet>
      )}
    </section>
  );
}
