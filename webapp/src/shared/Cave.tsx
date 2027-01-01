import type { ReactNode } from 'react';
import tall from '../pictures/cave-tall.webp';
import wide from '../pictures/cave-wide.webp';
import styles from './Cave.module.css';

interface CaveProps {
  /** `near` shows the cave whole, `far` leaves a glimpse of it above a long page. */
  view?: 'near' | 'far';
  className?: string;
  children: ReactNode;
}

/** A page of the menus, with the cave behind it. */
export function Cave({ view = 'near', className = '', children }: CaveProps) {
  return (
    <main className={`${styles.page} ${className}`} data-view={view}>
      <picture className={styles.picture}>
        <source media="(min-width: 60rem)" srcSet={wide} />
        <img src={tall} alt="" />
      </picture>
      {children}
    </main>
  );
}
