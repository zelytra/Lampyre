import { artOf } from '../art/art';
import type { Role } from '../protocol/Role';
import { ROLE_COLOR } from './roleColor';
import styles from './RoleBadge.module.css';

/** One drawing per role, matching its trade. */
const SHAPES: Record<Role, string> = {
  // A compass, a pickaxe, a mask and its snorkel, a charge, a cross, a flask.
  guide: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  geologist: 'M4 10c4-5 12-5 16 0M12 6.5V21',
  diver: 'M3 9h15v4c0 2-1.500 3-3 3h-1.500l-3-2.500-3 2.500H6c-1.500 0-3-1-3-3zM21 4v9c0 2-1 3-3 3',
  engineer: 'M7 10h10v11H7zM7 14h10M7 17h10M12 10c0-4 2-5 6-5',
  rescuer: 'M9.5 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z',
  biologist:
    'M10 3h4M11 3v7l-5 8.500c-.5 1.500 0 2.500 1.500 2.500h9c1.500 0 2-1 1.500-2.500L13 10V3M8.500 15.500h7',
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
