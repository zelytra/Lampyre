import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGame } from '../../game/store';
import { forgetTicket } from '../../net/tickets';
import type { Difficulty } from '../../protocol/Difficulty';
import type { Lobby as LobbyState } from '../../protocol/Lobby';
import { portraitOf } from '../../pictures';
import { Button } from '../../shared/Button';
import { Cave } from '../../shared/Cave';
import { Marked } from '../../shared/Marked';
import { RoleBadge } from '../../shared/RoleBadge';
import { ROLES } from '../../shared/roles';
import { Toast } from '../../shared/Toast';
import fields from '../../styles/fields.module.css';
import styles from './Lobby.module.css';

const DIFFICULTIES: Difficulty[] = ['calm', 'steady', 'ruthless'];

export function Lobby({ lobby }: { lobby: LobbyState }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const seat = useGame((state) => state.seat);
  const send = useGame((state) => state.send);
  const [copied, setCopied] = useState(false);
  const isHost = seat === lobby.host;
  const { min, max } = lobby.rolesEach;
  const mine = lobby.players.find((player) => player.seat === seat)?.roles ?? [];
  const invitation = `${location.origin}/e/${lobby.code}`;

  const copy = async () => {
    await navigator.clipboard.writeText(invitation);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const leave = () => {
    send({ type: 'leave' });
    forgetTicket(lobby.code);
    void navigate('/');
  };

  return (
    <Cave view="far" className={styles.page}>
      <header className={styles.header}>
        <h1>{t('lobby.title')}</h1>
        <Button look="quiet" onClick={leave}>
          {t('lobby.leave')}
        </Button>
      </header>

      <section className={styles.invite} aria-labelledby="invite">
        <h2 id="invite">{t('lobby.invite')}</h2>
        <p>{t('lobby.inviteHint')}</p>
        <output className={styles.code}>{lobby.code}</output>
        <div className={fields.row}>
          <input
            readOnly
            value={invitation}
            aria-label={t('lobby.invite')}
            className={fields.field}
          />
          <Button onClick={() => void copy()}>
            <span aria-live="polite">{t(copied ? 'lobby.copied' : 'lobby.copy')}</span>
          </Button>
        </div>
      </section>

      <section className={styles.crew} aria-labelledby="crew">
        <h2 id="crew">{t('lobby.crew', { count: lobby.players.length })}</h2>
        <ul>
          {lobby.players.map((player) => (
            <li key={player.seat} data-away={!player.connected}>
              <span className={styles.badges}>
                {player.roles.map((role) => (
                  <RoleBadge key={role} role={role} />
                ))}
              </span>
              <span className={styles.who}>
                <strong>{player.name}</strong>
                <span>
                  {[
                    ...player.roles.map((role) => t(`role.${role}.name`)),
                    player.seat === seat && t('lobby.you'),
                    player.seat === lobby.host && t('lobby.host'),
                    !player.connected && t('lobby.away'),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </span>
              {isHost && player.seat !== seat && (
                <Button
                  look="quiet"
                  aria-label={t('lobby.remove', { name: player.name })}
                  onClick={() => send({ type: 'remove', seat: player.seat })}
                >
                  <svg viewBox="0 0 16 16" className={styles.cross} aria-hidden="true">
                    <path d="M3 3l10 10M13 3L3 13" />
                  </svg>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <fieldset className={styles.roles}>
        <legend>{t(max > 1 ? 'lobby.roles' : 'lobby.role')}</legend>
        {max > min && <p className={styles.about}>{t('lobby.alone', { min, max })}</p>}
        {max === min && max > 1 && (
          <p className={styles.about}>
            {t('lobby.each', { count: max, players: lobby.players.length })}
          </p>
        )}
        {ROLES.map((role) => {
          const holder = lobby.players.find((player) => player.roles.includes(role));
          const chosen = mine.includes(role);
          return (
            <button
              key={role}
              type="button"
              className={styles.role}
              aria-pressed={chosen}
              disabled={holder !== undefined && !chosen}
              onClick={() => {
                // The team would be too small without them: another one has to take their place.
                if (!chosen || mine.length > min) send({ type: 'pickRole', role });
              }}
            >
              <span className={styles.portrait}>
                <img src={portraitOf(role)} alt="" width="400" height="500" />
              </span>
              <span>
                <strong>{t(`role.${role}.name`)}</strong> <Marked>{t(`role.${role}.lives`)}</Marked>
                <span className={styles.about}>
                  <Marked>
                    {holder && !chosen
                      ? t('lobby.takenBy', { name: holder.name })
                      : t(`role.${role}.about`)}
                  </Marked>
                </span>
              </span>
            </button>
          );
        })}
      </fieldset>

      <fieldset className={styles.difficulties} disabled={!isHost}>
        <legend>{t('lobby.difficulty')}</legend>
        {DIFFICULTIES.map((difficulty) => (
          <label key={difficulty} data-checked={lobby.difficulty === difficulty}>
            <input
              type="radio"
              name="difficulty"
              checked={lobby.difficulty === difficulty}
              onChange={() => send({ type: 'setDifficulty', difficulty })}
            />
            <strong>{t(`difficulty.${difficulty}.name`)}</strong>
            <span className={styles.about}>{t(`difficulty.${difficulty}.about`)}</span>
          </label>
        ))}
      </fieldset>

      <footer className={styles.footer}>
        {isHost ? (
          <Button look="primary" className={styles.start} onClick={() => send({ type: 'start' })}>
            {t('lobby.start')}
          </Button>
        ) : (
          <p>{t('lobby.waiting')}</p>
        )}
      </footer>
      <Toast />
    </Cave>
  );
}
