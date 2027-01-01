import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { joinSession, lookUpSession, SessionError, type SessionFailure } from '../../net/sessions';
import { rememberedName, rememberName } from '../../net/tickets';
import type { Lobby } from '../../protocol/Lobby';
import type { Ticket } from '../../protocol/Ticket';
import { Button } from '../../shared/Button';
import { Panel } from '../../shared/Panel';
import { Tabletop } from '../../shared/Tabletop';
import { useNameList } from '../../shared/useNameList';
import fields from '../../styles/fields.module.css';
import styles from './Session.module.css';

interface JoinFormProps {
  code: string;
  onJoined: (ticket: Ticket) => void;
}

const reasonOf = (error: unknown): SessionFailure =>
  error instanceof SessionError ? error.reason : 'network';

/** Where an invitation link leads: who is already there, and a name to give. */
export function JoinForm({ code, onJoined }: JoinFormProps) {
  const { t } = useTranslation();
  const list = useNameList();
  const [name, setName] = useState(rememberedName);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [failure, setFailure] = useState<SessionFailure | null>(null);

  useEffect(() => {
    let current = true;
    lookUpSession(code).then(
      (found) => current && setLobby(found),
      (error: unknown) => current && setFailure(reasonOf(error)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFailure(null);
    try {
      const ticket = await joinSession(code, name);
      rememberName(name.trim());
      onJoined(ticket);
    } catch (error) {
      setFailure(reasonOf(error));
    }
  };

  return (
    <Tabletop className={styles.notice}>
      <Panel
        level={1}
        title={t('join.title')}
        sign="enter"
        tint="#2b9ccc"
        seed={14}
        className={styles.card}
      >
        {lobby && (
          <>
            <p>
              {t('join.invited', { code, names: list(lobby.players.map((player) => player.name)) })}
            </p>
            <form onSubmit={(event) => void submit(event)} className={styles.join}>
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
              <Button look="primary" type="submit">
                {t('join.submit')}
              </Button>
            </form>
          </>
        )}
        {failure && (
          <p role="alert" className={styles.failure}>
            {t(`failure.${failure}`)}
          </p>
        )}
        <Link to="/">{t('join.back')}</Link>
      </Panel>
    </Tabletop>
  );
}
