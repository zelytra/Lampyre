import { useTranslation } from 'react-i18next';
import type { Echo } from '../protocol/Echo';
import type { Feature } from '../protocol/Feature';
import { Dialog } from './Dialog';
import styles from './HelpDialog.module.css';
import { Icon } from './Icon';
import { ECHO_ICON } from './icons';
import { Marked } from './Marked';
import { PrintedRoom } from './PrintedRoom';
import { RoleBadge } from './RoleBadge';
import { ROLES } from './roles';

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
const SECTIONS = ['round', 'turn', 'die', 'prowlers'] as const;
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
const ECHOES: Echo[] = ['tremor', 'flood', 'spores', 'caveIn', 'prowl', 'dark'];

/** A room of each kind, as it may come out of the pile. */
const printOf = (feature: Feature) => ({
  openings: feature === 'den' || feature === 'fault' ? 13 : 5,
  slope: feature === 'ledge' || feature === 'slide' ? 0 : null,
  breaks: feature === 'fault' ? [2, 5] : null,
});

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog title={t('help.title')} onClose={onClose}>
      <p>{t('help.goal')}</p>
      <section>
        <h3>{t('help.signsTitle')}</h3>
        <ul className={styles.list}>
          {SIGNS.map((sign) => (
            <li key={sign}>
              <Icon name={sign} />
              <p>{t(`help.signs.${sign}`)}</p>
            </li>
          ))}
        </ul>
      </section>
      {SECTIONS.map((section) => (
        <section key={section}>
          <h3>{t(`help.${section}Title`)}</h3>
          <p>
            <Marked>{t(`help.${section}`)}</Marked>
          </p>
        </section>
      ))}
      <section>
        <h3>{t('help.piecesTitle')}</h3>
        <ul className={styles.list}>
          {(Object.keys(PIECES) as (keyof typeof PIECES)[]).map((piece) => (
            <li key={piece}>
              <Icon name={PIECES[piece]} />
              <p>{t(`help.pieces.${piece}`)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{t('help.roomsTitle')}</h3>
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
        <h3>{t('help.echoesTitle')}</h3>
        <ul className={styles.list}>
          {ECHOES.map((echo) => (
            <li key={echo}>
              <Icon name={ECHO_ICON[echo]} />
              <p>
                <strong>{t(`echo.${echo}.name`)}</strong> <Marked>{t(`echo.${echo}.about`)}</Marked>
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{t('help.rolesTitle')}</h3>
        <ul className={styles.list}>
          {ROLES.map((role) => (
            <li key={role}>
              <RoleBadge role={role} />
              <p>
                <strong>{t(`role.${role}.name`)}</strong> <Marked>{t(`role.${role}.lives`)}</Marked>
                <br />
                <Marked>{t(`role.${role}.about`)}</Marked>
              </p>
            </li>
          ))}
        </ul>
      </section>
      <p>{t('help.controls')}</p>
    </Dialog>
  );
}
