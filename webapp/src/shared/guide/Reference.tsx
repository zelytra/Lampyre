import { useTranslation } from 'react-i18next';
import { GUIDE } from '../../i18n/guide';
import type { Feature } from '../../protocol/Feature';
import { DangerList } from '../DangerList';
import { Icon } from '../Icon';
import { Marked } from '../Marked';
import { PrintedRoom } from '../PrintedRoom';
import { RoleCard } from '../RoleCard';
import { ROLES } from '../roles';
import styles from './Reference.module.css';

const SIGNS = ['action', 'life', 'die'] as const;
const PIECES = {
  active: 'round',
  flood: 'water',
  rubble: 'rubble',
  spores: 'spores',
  rope: 'rope',
  blast: 'charge',
  down: 'life',
  hidden: 'night',
} as const;
const ROOMS: Feature[] = [
  'gallery',
  'basin',
  'spores',
  'fault',
  'den',
  'squeeze',
  'ledge',
  'slide',
  'rough',
  'skylight',
];

/** A room of each kind, as it may come out of the pile. */
const printOf = (feature: Feature) => ({
  openings: feature === 'den' || feature === 'fault' ? 13 : 5,
  slope: feature === 'ledge' || feature === 'slide' ? 0 : null,
  breaks: feature === 'fault' ? [2, 5] : null,
});

/** Everything there is in the box, to find again what one has read. */
export function Reference() {
  const { t } = useTranslation();
  const { t: told } = useTranslation(GUIDE);
  return (
    <div className={styles.reference}>
      <section>
        <h3>{told('signsTitle')}</h3>
        <ul className={styles.list}>
          {SIGNS.map((sign) => (
            <li key={sign}>
              <Icon name={sign} />
              <p>{told(`signs.${sign}`)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{told('piecesTitle')}</h3>
        <ul className={styles.list}>
          {(Object.keys(PIECES) as (keyof typeof PIECES)[]).map((piece) => (
            <li key={piece}>
              <Icon name={PIECES[piece]} />
              <p>{told(`pieces.${piece}`)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{told('roomsTitle')}</h3>
        <ul className={styles.list}>
          {ROOMS.map((feature) => (
            <li key={feature}>
              <PrintedRoom feature={feature} {...printOf(feature)} className={styles.room} />
              <p>
                <strong>{t(`feature.${feature}.name`)}</strong>{' '}
                <Marked>{t(`feature.${feature}.about`)}</Marked>
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{told('echoesTitle')}</h3>
        <DangerList card={null} />
      </section>
      <section>
        <h3>{told('rolesTitle')}</h3>
        <p>{told('powers')}</p>
        <div className={styles.cards}>
          {ROLES.map((role) => (
            <RoleCard key={role} role={role} />
          ))}
        </div>
      </section>
    </div>
  );
}
