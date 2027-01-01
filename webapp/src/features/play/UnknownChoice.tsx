import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Action } from '../../protocol/Action';
import type { GameView } from '../../protocol/GameView';
import { Button } from '../../shared/Button';
import { Icon } from '../../shared/Icon';
import { ACTION_ICON } from '../../shared/icons';
import { Marked } from '../../shared/Marked';
import styles from './UnknownChoice.module.css';

interface UnknownChoiceProps {
  view: GameView;
  onChoose: (action: Action) => void;
  onClose: () => void;
}

/** Asked over the board when an unknown room is pressed: go in, or only look? */
export function UnknownChoice({ view, onChoose, onClose }: UnknownChoiceProps) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-choice]')?.focus();
  }, []);
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div ref={box} className={styles.box} role="dialog" aria-labelledby="unknown">
      <header className={styles.header}>
        <h3 id="unknown">{t('turn.unknown')}</h3>
        <Button look="quiet" onClick={onClose}>
          {t('unknown.cancel')}
        </Button>
      </header>
      <div className={styles.choices}>
        {(['reveal', 'explore'] as const).map((type) => {
          const option = view.options.find(({ action }) => action.type === type);
          if (!option) return null;
          const { action, blocked, cost } = option;
          return (
            <button
              key={type}
              type="button"
              className={styles.choice}
              data-choice={type}
              aria-disabled={blocked !== null}
              onClick={() => {
                if (!blocked) onChoose(action);
              }}
            >
              <Icon name={ACTION_ICON[type]!} />
              <strong>{t(`action.${type}`)}</strong>
              <span>{blocked ? t(`block.${blocked}`) : t(`unknown.${type}`)}</span>
              <span className={styles.cost}>
                <Marked>{t('turn.cost', { count: cost })}</Marked>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
