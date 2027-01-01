import { type KeyboardEventHandler, type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Dialog.module.css';
import { IconButton } from './IconButton';

interface DialogProps {
  title: string;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler;
  children: ReactNode;
}

/** The browser's own modal: it traps the focus, closes on Escape and hides the rest. */
export function Dialog({ title, onClose, onKeyDown, children }: DialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    // jsdom has no modal: the content is enough for a test.
    if (typeof element?.showModal === 'function') {
      element.showModal();
      // The browser goes to the first button, which closes it: a text is read from its start.
      element.focus();
    } else element?.setAttribute('open', '');
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      tabIndex={-1}
      aria-label={title}
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <IconButton label={t('app.close')} path="M6 6l12 12M18 6L6 18" onClick={onClose} />
      </header>
      {children}
    </dialog>
  );
}
