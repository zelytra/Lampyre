import { artOf } from '../art/art';
import type { Role } from '../protocol/Role';
import { ROLE_COLOR, ROLE_INK } from './roleColor';
import { TRADE } from './trades';
import styles from './RoleBadge.module.css';

export function RoleBadge({ role }: { role: Role }) {
  const art = artOf(`role/${role}`);
  return (
    <svg
      viewBox="0 0 24 24"
      className={styles.badge}
      data-art={art !== undefined}
      style={{ background: ROLE_COLOR[role], color: ROLE_INK[role] }}
      aria-hidden="true"
    >
      {art ? <image href={art} width="24" height="24" /> : <path d={TRADE[role]} />}
    </svg>
  );
}
