import { type FormEvent, lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { openSession, SessionError, type SessionFailure } from '../../net/sessions';
import { rememberedName, rememberName, saveTicket } from '../../net/tickets';
import { Button } from '../../shared/Button';
import { Tabletop } from '../../shared/Tabletop';
import { Icon } from '../../shared/Icon';
import { LetterField } from '../../shared/Letters';
import { Panel } from '../../shared/Panel';
import { Wordmark } from '../../shared/Wordmark';
import fields from '../../styles/fields.module.css';
import styles from './Home.module.css';

// The rules are a page of their own: whoever follows an invitation does not wait for them.
const HelpDialog = lazy(() =>
  import('../../shared/HelpDialog').then((module) => ({ default: module.HelpDialog })),
);

export function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState(rememberedName);
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<SessionFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  const open = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const ticket = await openSession(name);
      rememberName(name.trim());
      saveTicket(ticket);
      await navigate(`/e/${ticket.code}`);
    } catch (error) {
      setFailure(error instanceof SessionError ? error.reason : 'network');
      setBusy(false);
    }
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) rememberName(name.trim());
    void navigate(`/e/${encodeURIComponent(code.trim().toUpperCase())}`);
  };

  return (
    <Tabletop className={styles.page}>
      <header className={styles.hero}>
        <Wordmark className={styles.name} />
        <p className={styles.tagline}>{t('app.tagline')}</p>
      </header>

      <div className={styles.forms}>
        <Panel title={t('home.openTitle')} sign="enter" tint="#2b9ccc" seed={14}>
          <p className={styles.pitch}>{t('home.pitch')}</p>
          <form onSubmit={(event) => void open(event)} className={styles.form}>
            <label className={fields.label}>
              {t('home.name')}
              <input
                className={fields.field}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={20}
                autoComplete="nickname"
                required
              />
            </label>
            <Button look="primary" type="submit" disabled={busy}>
              {t('home.open')}
            </Button>
            {failure && (
              <p role="alert" className={styles.failure}>
                {t(`failure.${failure}`)}
              </p>
            )}
          </form>
        </Panel>

        <form onSubmit={join} className={styles.ticket}>
          <h2 className={styles.invited}>{t('home.joinTitle')}</h2>
          <label htmlFor="code" className={fields.label}>
            {t('home.code')}
          </label>
          <div className={fields.row}>
            <LetterField id="code" value={code} onChange={setCode} />
            <Button type="submit">{t('home.join')}</Button>
          </div>
        </form>

        <Button className={styles.rules} onClick={() => setHelp(true)}>
          <Icon name="cards" /> {t('home.rules')}
        </Button>
      </div>
      <Suspense>{help && <HelpDialog onClose={() => setHelp(false)} />}</Suspense>
    </Tabletop>
  );
}
