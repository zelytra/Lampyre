import { useTranslation } from 'react-i18next';
import type { Cue } from '../../game/store';
import type { GameView } from '../../protocol/GameView';
import { DangerList } from '../../shared/DangerList';
import { GlanceSheet } from '../../shared/GlanceSheet';
import { useGlance } from '../../shared/useGlance';
import styles from './DangerDeck.module.css';
import { EchoCard } from './EchoCard';

/** The cards of the pit, and the sheet that reminds what each of them does. */
export function DangerDeck({ view, cue }: { view: GameView; cue: Cue | null }) {
  const { t } = useTranslation();
  const glance = useGlance<'dangers'>();
  const hover = glance.hover('dangers');
  return (
    <>
      <EchoCard view={view} cue={cue} hover={hover}>
        <button type="button" className={styles.open} {...hover} {...glance.press('dangers')}>
          {t('board.cheatSheet')}
        </button>
      </EchoCard>
      {glance.open && (
        <GlanceSheet
          label={t('board.dangers')}
          pinned={glance.open.pinned}
          onClose={glance.close}
          className={styles.sheet}
          {...hover}
        >
          <h2 className={styles.title}>{t('board.dangers')}</h2>
          <DangerList card={view.card} />
        </GlanceSheet>
      )}
    </>
  );
}
