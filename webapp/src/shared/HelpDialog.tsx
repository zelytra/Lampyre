import { useTranslation } from 'react-i18next';
import type { Echo } from '../protocol/Echo';
import { Dialog } from './Dialog';

const SECTIONS = ['round', 'turn', 'die', 'prowlers'] as const;
const ECHOES: Echo[] = ['tremor', 'flood', 'spores', 'caveIn', 'prowl', 'dark'];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog title={t('help.title')} onClose={onClose}>
      <p>{t('help.goal')}</p>
      {SECTIONS.map((section) => (
        <section key={section}>
          <h3>{t(`help.${section}Title`)}</h3>
          <p>{t(`help.${section}`)}</p>
        </section>
      ))}
      <section>
        <h3>{t('help.echoesTitle')}</h3>
        <ul>
          {ECHOES.map((echo) => (
            <li key={echo}>
              <strong>{t(`echo.${echo}.name`)}</strong> {t(`echo.${echo}.about`)}
            </li>
          ))}
        </ul>
      </section>
      <p>{t('help.controls')}</p>
    </Dialog>
  );
}
