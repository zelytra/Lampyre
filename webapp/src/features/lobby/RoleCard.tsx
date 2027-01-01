import { type CSSProperties, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Role } from '../../protocol/Role';
import { CaveArt } from '../../shared/CaveArt';
import { Icon } from '../../shared/Icon';
import { Marked } from '../../shared/Marked';
import { artOf } from '../../art/art';
import { Pawn } from '../../shared/Pawn';
import { RoleBadge } from '../../shared/RoleBadge';
import { ROLE_COLOR } from '../../shared/roleColor';
import { ROLES } from '../../shared/roles';
import { Scribble } from '../../shared/Scribble';
import { TRADE } from '../../shared/trades';
import styles from './RoleCard.module.css';

const POWERS = ['first', 'second'] as const;

interface RoleCardProps {
  role: Role;
  chosen: boolean;
  /** Who else plays this explorer. */
  holder?: string;
  onPick: () => void;
}

/** An explorer as a card to pick: their pawn, their lives, what they can do and for how much. */
export function RoleCard({ role, chosen, holder, onPick }: RoleCardProps) {
  const { t } = useTranslation();
  const id = useId();
  const taken = holder !== undefined;
  const art = artOf(`role/${role}`);
  return (
    <button
      type="button"
      className={styles.card}
      style={{ '--role': ROLE_COLOR[role] } as CSSProperties}
      aria-pressed={chosen}
      aria-labelledby={taken ? `${id}name ${id}holder` : `${id}name`}
      aria-describedby={`${id}about`}
      disabled={taken}
      onClick={onPick}
    >
      <span className={styles.window}>
        <CaveArt tint={ROLE_COLOR[role]} seed={ROLES.indexOf(role) + 3} className={styles.cave} />
        <Scribble className={styles.trade}>
          <path d={TRADE[role]} transform="translate(14.5 7.5) scale(1.46)" strokeWidth="1.7" />
        </Scribble>
        {art ? <RoleBadge role={role} /> : <Pawn role={role} />}
      </span>
      <strong id={`${id}name`} className={styles.name}>
        {t(`role.${role}.name`)}
      </strong>{' '}
      <span id={`${id}about`} className={styles.about}>
        <span className={styles.lives}>
          <Marked>{t(`role.${role}.lives`)}</Marked>
        </span>{' '}
        <span className={styles.motto}>{t(`role.${role}.motto`)}</span>{' '}
        {POWERS.map((power) => (
          <span key={power} className={styles.power}>
            <strong className={styles.skill}>{t(`role.${role}.powers.${power}.name`)}</strong>{' '}
            <span className={styles.cost}>
              <Marked>{t(`role.${role}.powers.${power}.cost`)}</Marked>
            </span>{' '}
            <span className={styles.effect}>
              <Marked>{t(`role.${role}.powers.${power}.about`)}</Marked>
            </span>{' '}
          </span>
        ))}
      </span>
      <span className={styles.foot}>
        <span>
          <Icon name="prowler" /> {t(`role.${role}.rank`)}
        </span>{' '}
        {taken && <span id={`${id}holder`}>{t('lobby.takenBy', { name: holder })}</span>}
        {chosen && <span className={styles.chosen}>{t('lobby.chosen')}</span>}
      </span>
    </button>
  );
}
