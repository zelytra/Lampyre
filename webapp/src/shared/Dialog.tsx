import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** The browser's own modal: it traps the focus, closes on Escape and hides the rest. */
export function Dialog({ title, onClose, children }: DialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    // jsdom has no modal: the content is enough for a test.
    if (typeof element?.showModal === 'function') {
      element.showModal();
      // The browser goes to the first button, which is at the end: a text is read from its start.
      element.focus();
      element.scrollTop = 0;
    } else element?.setAttribute('open', '');
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      tabIndex={-1}
      aria-label={title}
      onClose={onClose}
    >
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.body}>{children}</div>
      <Button look="primary" onClick={onClose}>
        {t('app.close')}
      </Button>
    </dialog>
  );
}
