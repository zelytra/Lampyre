import type { ReactNode } from 'react';
import { CaveArt } from './CaveArt';
import { type IconName, SHAPES } from './icons';
import styles from './Panel.module.css';
import { Scribble } from './Scribble';

interface PictureProps {
  /** The colour of the light at the end of the cave. */
  tint: string;
  seed: number;
  sign: IconName;
  className?: string;
}

/** The picture of a card: a sign painted in a cave. */
export function Picture({ tint, seed, sign, className = '' }: PictureProps) {
  return (
    <span className={`${styles.picture} ${className}`}>
      <CaveArt tint={tint} seed={seed} />
      <Scribble>
        <path d={SHAPES[sign]} transform="translate(14.5 7.5) scale(1.46)" strokeWidth="1.7" />
      </Scribble>
    </span>
  );
}

interface PanelProps extends PictureProps {
  title: string;
  /** Names the title, for the section that holds the panel. */
  id?: string;
  level?: 1 | 2;
  children: ReactNode;
}

/** A card of the box lying on the table: its picture, its title brushed over it, and the rest. */
export function Panel({ title, id, level = 2, children, className = '', ...picture }: PanelProps) {
  const Title = `h${level}` as const;
  return (
    <div className={`${styles.panel} ${className}`}>
      <Picture {...picture} />
      <Title id={id} className={styles.title}>
        {title}
      </Title>
      <div className={styles.body}>{children}</div>
    </div>
  );
}
