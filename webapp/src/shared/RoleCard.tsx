import { type CSSProperties, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Role } from '../protocol/Role';
import { CaveArt } from './CaveArt';
import { Icon } from './Icon';
import { Marked } from './Marked';
import { artOf } from '../art/art';
import { Pawn } from './Pawn';
import { RoleBadge } from './RoleBadge';
import { ROLE_COLOR } from './roleColor';
import { ROLES } from './roles';
import { Scribble } from './Scribble';
import { TRADE } from './trades';
import { PowerScene } from './powers/PowerScene';
import styles from './RoleCard.module.css';

const POWERS = ['first', 'second'] as const;

interface RoleCardProps {
  role: Role;
  chosen?: boolean;
  /** Who else plays this explorer. */
  holder?: string;
  /** Without it, there is nothing but to read the card. */
  onPick?: () => void;
}

/**
 * The card of an explorer, to pick or to read: their pawn, their lives, what they can do and for how much. A power
 * that is clicked is played in the picture, in the place of the pawn.
 */
export function RoleCard({ role, chosen = false, holder, onPick }: RoleCardProps) {
  const { t } = useTranslation();
  const id = useId();
  const [played, setPlayed] = useState<(typeof POWERS)[number] | null>(null);
  const taken = holder !== undefined;
  const art = artOf(`role/${role}`);
  return (
    <div
      role="group"
      className={styles.card}
      style={{ '--role': ROLE_COLOR[role] } as CSSProperties}
      aria-labelledby={`${id}name`}
      data-chosen={chosen}
      data-taken={onPick && taken}
    >
      {/* All of the card but its powers. */}
      {onPick && (
        <button
          type="button"
          className={styles.pick}
          aria-pressed={chosen}
          aria-labelledby={taken ? `${id}name ${id}holder` : `${id}name`}
          aria-describedby={`${id}motto`}
          disabled={taken}
          onClick={onPick}
        />
      )}
      <span className={styles.window}>
        {played ? (
          <PowerScene key={played} role={role} power={played} />
        ) : (
          <>
            <CaveArt
              tint={ROLE_COLOR[role]}
              seed={ROLES.indexOf(role) + 3}
              className={styles.cave}
            />
            <Scribble className={styles.trade}>
              <path d={TRADE[role]} transform="translate(14.5 7.5) scale(1.46)" strokeWidth="1.7" />
            </Scribble>
            {art ? <RoleBadge role={role} /> : <Pawn role={role} />}
          </>
        )}
      </span>
      <strong id={`${id}name`} className={styles.name}>
        {t(`role.${role}.name`)}
      </strong>{' '}
      <div className={styles.about}>
        <span className={styles.lives} data-aside={played !== null}>
          <Marked>{t(`role.${role}.lives`)}</Marked>
        </span>{' '}
        <span id={`${id}motto`} className={styles.motto}>
          {t(`role.${role}.motto`)}
        </span>{' '}
        {POWERS.map((power) => (
          <button
            key={power}
            type="button"
            className={styles.power}
            aria-pressed={played === power}
            onClick={() => setPlayed(played === power ? null : power)}
          >
            <strong className={styles.skill}>{t(`role.${role}.powers.${power}.name`)}</strong>{' '}
            <span className={styles.cost}>
              <Marked>{t(`role.${role}.powers.${power}.cost`)}</Marked>
            </span>{' '}
            <span className={styles.effect}>
              <Marked>{t(`role.${role}.powers.${power}.about`)}</Marked>
            </span>{' '}
            <svg viewBox="0 0 16 16" className={styles.play} aria-hidden="true">
              <path d={played === power ? 'M4 4h8v8H4z' : 'M5 3l8 5-8 5z'} />
            </svg>
          </button>
        ))}
      </div>
      <span className={styles.foot}>
        <span>
          <Icon name="prowler" /> {t(`role.${role}.rank`)}
        </span>{' '}
        {taken && <span id={`${id}holder`}>{t('lobby.takenBy', { name: holder })}</span>}
        {chosen && <span className={styles.chosen}>{t('lobby.chosen')}</span>}
      </span>
    </div>
  );
}
