import { artOf } from '../art/art';
import type { Role } from '../protocol/Role';
import { ROLE_COLOR } from './roleColor';
import styles from './RoleBadge.module.css';

/** One drawing per role, matching what its figure carries on the board. */
const SHAPES: Record<Role, string> = {
  lamplighter: 'M12 3c3 4 4.500 6 4.500 8.500a4.500 4.500 0 0 1-9 0C7.500 9 9 7 12 3zM12 17v4',
  surveyor: 'M5 9l11-4 2 4-11 4zM11 12l-4 9M12 12l4 9',
  dowser: 'M12 21v-8M12 13L6 4M12 13l6-9',
  timberer: 'M5 21V8M19 21V8M3 8h18M7 12l-2 3M17 12l2 3',
  herbalist: 'M12 21V10M12 13c-5 0-7-3-7-7 5 0 7 3 7 7zM12 10c0-4 2-7 7-7 0 5-3 7-7 7z',
  whistler: 'M4 10h4l8-5v14l-8-5H4zM19 9c1 2 1 4 0 6',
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
