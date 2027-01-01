import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { openSession, SessionError, type SessionFailure } from '../../net/sessions';
import { rememberedName, rememberName, saveTicket } from '../../net/tickets';
import { Button } from '../../shared/Button';
import { Cave } from '../../shared/Cave';
import { HelpDialog } from '../../shared/HelpDialog';
import { Wordmark } from '../../shared/Wordmark';
import fields from '../../styles/fields.module.css';
import styles from './Home.module.css';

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
    <Cave className={styles.page}>
      <header className={styles.hero}>
        <Wordmark className={styles.name} />
        <p className={styles.tagline}>{t('app.tagline')}</p>
      </header>

      <div className={styles.forms}>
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

        <form onSubmit={join} className={styles.form}>
          <label htmlFor="code" className={fields.label}>
            {t('home.code')}
          </label>
          <div className={fields.row}>
            <input
              id="code"
              className={`${fields.field} ${styles.code}`}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
            />
            <Button type="submit">{t('home.join')}</Button>
          </div>
        </form>

        <Button look="quiet" className={styles.rules} onClick={() => setHelp(true)}>
          {t('home.rules')}
        </Button>
      </div>
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </Cave>
  );
}
