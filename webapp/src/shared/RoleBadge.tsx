import { artOf } from '../art/art';
import type { Role } from '../protocol/Role';
import { ROLE_COLOR } from './roleColor';
import styles from './RoleBadge.module.css';

/** One drawing per role, matching its trade. */
const SHAPES: Record<Role, string> = {
  // A mask and its snorkel, an eye, a pickaxe, a charge.
  diver: 'M3 9h15v4c0 2-1.5 3-3 3h-1.5l-3-2.5-3 2.5H6c-1.5 0-3-1-3-3zM21 4v9c0 2-1 3-3 3',
  scout:
    'M2 12c5-7.5 15-7.5 20 0-5 7.5-15 7.5-20 0zM12 8.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 0 0 0-6.4z',
  geologist: 'M4 10c4-5 12-5 16 0M12 6.5V21',
  engineer: 'M7 10h10v11H7zM7 14h10M7 17h10M12 10c0-4 2-5 6-5',
  // A carabiner, a plaster, a shield, a flag.
  climber: 'M9.5 9.5V7.5a4.5 4.5 0 0 1 9 0v8.5a5 5 0 0 1-10 0M8.5 16l1-6.5M9.5 12h3',
  medic:
    'M4.3 12.7l8.4-8.4a4.95 4.95 0 0 1 7 7l-8.4 8.4a4.95 4.95 0 0 1-7-7zM8.5 8.5l7 7M12 10.5v.01M13.5 12v.01M10.5 12v.01M12 13.5v.01',
  bodyguard: 'M12 3l8 2.8v5.7c0 5-3.2 8-8 9.7-4.8-1.7-8-4.7-8-9.7V5.8zM12 7.5v9',
  leader: 'M6 21.5V3M6 4h13l-3.5 4.5L19 13H6',
};

export function RoleBadge({ role }: { role: Role }) {
  const art = artOf(`role/${role}`);
  return (
    <svg
      viewBox="0 0 24 24"
      className={styles.badge}
      data-art={art !== undefined}
      style={{ color: ROLE_COLOR[role] }}
      aria-hidden="true"
    >
      {art ? <image href={art} width="24" height="24" /> : <path d={SHAPES[role]} />}
    </svg>
  );
}
