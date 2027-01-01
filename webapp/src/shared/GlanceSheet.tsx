import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './GlanceSheet.module.css';
import type { Hover } from './useGlance';

interface GlanceSheetProps extends Hover {
  label: string;
  pinned: boolean;
  onClose: () => void;
  /** Where it goes on a wide screen. On a phone it is in the middle. */
  className: string;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/** What `useGlance` shows. Pinned, a press anywhere else closes it, and does nothing more. */
export function GlanceSheet(props: GlanceSheetProps) {
  const { label, pinned, onClose, className, ref, children, ...hover } = props;
  const { t } = useTranslation();
  return (
    <>
      {pinned && (
        <button
          type="button"
          className={styles.veil}
          aria-label={t('app.close')}
          onClick={onClose}
        />
      )}
      <div
        ref={ref}
        role="dialog"
        aria-label={label}
        className={`${styles.sheet} ${className}`}
        {...hover}
      >
        {children}
      </div>
    </>
  );
}
