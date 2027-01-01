import { useEffect, useRef } from 'react';
import { type Print, printRoom } from '../scene/survey';
import styles from './PrintedRoom.module.css';

interface PrintedRoomProps extends Print {
  /** Two tiles of the same kind are not the same drawing. */
  seed?: number;
  /** What it is, when nothing beside it says so. */
  label?: string;
  /** How many pixels it has on a side: twice what it is shown at, for the screens of phones. */
  sharpness?: number;
  className?: string;
}

/** A tile seen from above, printed as it is on the board. */
export function PrintedRoom(props: PrintedRoomProps) {
  const { feature, openings, slope, breaks, seed = 1, label, className = '' } = props;
  const { sharpness = 256 } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const faces = breaks?.join();
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen) return;
    const numbers = faces?.split(',').map(Number) ?? null;
    printRoom(pen, { feature, openings, slope, breaks: numbers }, seed, sharpness);
  }, [feature, openings, slope, faces, seed, sharpness]);
  return (
    <canvas
      ref={canvas}
      width={sharpness}
      height={sharpness}
      className={`${styles.room} ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
