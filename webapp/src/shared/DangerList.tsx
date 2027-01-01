import { useTranslation } from 'react-i18next';
import type { Card } from '../protocol/Card';
import type { Echo } from '../protocol/Echo';
import styles from './DangerList.module.css';
import { Icon } from './Icon';
import { ECHO_ICON } from './icons';
import { Marked } from './Marked';

const ECHOES = Object.keys(ECHO_ICON) as Echo[];

/** What each card of the pit does. The one in force stands out. */
export function DangerList({ card }: { card: Card | null }) {
  const { t } = useTranslation();
  return (
    <ul className={styles.list}>
      {ECHOES.map((echo) => {
        const current = card?.echo === echo;
        return (
          <li key={echo} aria-current={current} data-echo={echo}>
            <Icon name={ECHO_ICON[echo]} />
            <p>
              <strong>{t(`echo.${echo}.name`)}</strong>{' '}
              {current && <span className={styles.current}>{t('board.current')}</span>}{' '}
              <span className={styles.about}>
                <Marked>{t(`echo.${echo}.about`)}</Marked>{' '}
                {current && card.twice && t('board.twice')}
              </span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
