import { useTranslation } from 'react-i18next';
import { isOpen, SIDES } from '../../game/grid';
import { skylightFound } from '../../game/selectors';
import type { GameView } from '../../protocol/GameView';
import type { Room } from '../../protocol/Room';
import styles from './RoomStack.module.css';

const WIDTH = 64;
/** Half the height of a room lying on the pile, seen from above and from the side. */
const SLANT = 15;
const THICKNESS = 1.35;

const middle = WIDTH / 2;
/** The two front edges of the room that lies `level` rooms above the table. */
const edge = (y: number) => `M0 ${y}L${middle} ${y + SLANT}L${WIDTH} ${y}`;
const top = (y: number) => `M${middle} ${y - SLANT}L${WIDTH} ${y}L${middle} ${y + SLANT}L0 ${y}Z`;

/** The pile of rooms nobody has seen, face down: it goes down with the game, one line per room. */
export function RoomStack({ view }: { view: GameView }) {
  const { t } = useTranslation();
  const { rooms, roomsLeft, skylightAmongLast } = view;
  const hidden = !skylightFound(view);
  const table = SLANT + rooms * THICKNESS;
  const height = table + SLANT + 2;
  const surface = table - roomsLeft * THICKNESS;
  return (
    <div className={styles.stack}>
      <svg
        viewBox={`-1 -1 ${WIDTH + 2} ${height + 1}`}
        className={styles.pile}
        role="img"
        aria-label={t('board.stack', { left: roomsLeft, total: rooms })}
      >
        <path d={top(table)} className={styles.table} />
        {roomsLeft > 0 && (
          <path
            d={`M0 ${surface}L0 ${table}L${middle} ${table + SLANT}L${WIDTH} ${table}L${WIDTH} ${surface}Z`}
            className={styles.side}
          />
        )}
        {Array.from({ length: roomsLeft }, (_, level) => (
          <path
            key={level}
            d={edge(table - level * THICKNESS)}
            className={styles.layer}
            data-layer={hidden && level < skylightAmongLast ? 'last' : 'room'}
          />
        ))}
        {roomsLeft > 0 && <path d={top(surface)} className={styles.top} />}
        {/* The room that has just left the pile, drawn again each time the pile goes down. */}
        {roomsLeft < rooms && <path key={roomsLeft} d={top(surface)} className={styles.drawn} />}
      </svg>
      <p aria-hidden="true">{t('board.outOf', { value: roomsLeft, total: rooms })}</p>
      {hidden && roomsLeft <= skylightAmongLast && (
        <p className={styles.near}>{t('board.exitNear')}</p>
      )}
      {view.kept && <KeptRoom room={view.kept} />}
    </div>
  );
}

/** Where the wall of each side is, in the same order as the directions. */
const WALLS = ['M22 2v20', 'M2 22h20', 'M2 2v20', 'M2 2h20'];

/** The room the geologist has set aside: its name, and its walls seen from above. */
function KeptRoom({ room }: { room: Room }) {
  const { t } = useTranslation();
  const label = t('board.kept', { feature: t(`feature.${room.feature}.name`) });
  return (
    <div className={styles.kept}>
      <svg viewBox="0 0 24 24" role="img" aria-label={label}>
        <rect x="2" y="2" width="20" height="20" />
        {SIDES.map((dir) => (
          <path key={dir} d={WALLS[dir]} data-open={isOpen(room.openings, dir)} />
        ))}
      </svg>
      <p aria-hidden="true">{label}</p>
    </div>
  );
}
