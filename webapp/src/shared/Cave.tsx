import type { ReactNode } from 'react';
import tall from '../pictures/cave-tall.webp';
import ultrawide from '../pictures/cave-ultrawide.webp';
import wideLarge from '../pictures/cave-wide-large.webp';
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
        <source media="(min-width: 60rem) and (min-aspect-ratio: 2/1)" srcSet={ultrawide} />
        <source
          media="(min-width: 60rem)"
          srcSet={`${wide} 1920w, ${wideLarge} 3840w`}
          sizes="100vw"
        />
        <img src={tall} alt="" />
      </picture>
      {children}
    </main>
  );
}
