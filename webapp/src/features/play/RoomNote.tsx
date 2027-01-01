import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tile } from '../../protocol/Tile';
import { Icon } from '../../shared/Icon';
import { Marked } from '../../shared/Marked';
import { Breaks } from './Breaks';
import styles from './RoomNote.module.css';

interface RoomNoteProps {
  tile: Tile;
  /** The gas is out. */
  spores: boolean;
  ref?: Ref<HTMLDivElement>;
}

/** What a room of the board does, and what has happened to it. `Inspector` keeps it beside it. */
export function RoomNote({ tile, spores, ref }: RoomNoteProps) {
  const { t } = useTranslation();
  const { feature, breaks, flooded, rubble, roped, blasted } = tile;
  const states = [
    { icon: 'water', key: 'flooded', on: flooded },
    { icon: 'spores', key: 'spores', on: spores && feature === 'spores' },
    { icon: 'rubble', key: 'rubble', on: rubble },
    { icon: 'rope', key: 'roped', on: roped },
    { icon: 'charge', key: 'blasted', on: blasted !== 0 },
  ] as const;
  return (
    <div ref={ref} role="tooltip" className={styles.note}>
      <strong className={styles.name}>{t(`feature.${feature}.name`)}</strong>
      <p>
        <Marked>{t(`feature.${feature}.about`)}</Marked> <Breaks faces={breaks} />
      </p>
      {states.map(
        ({ icon, key, on }) =>
          on && (
            <p key={key} className={styles.state}>
              <Icon name={icon} />
              <span>
                <Marked>{t(`room.state.${key}`)}</Marked>
              </span>
            </p>
          ),
      )}
    </div>
  );
}
