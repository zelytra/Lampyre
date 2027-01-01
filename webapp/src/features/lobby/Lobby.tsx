import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGame } from '../../game/store';
import { forgetTicket } from '../../net/tickets';
import type { Difficulty } from '../../protocol/Difficulty';
import type { Lobby as LobbyState } from '../../protocol/Lobby';
import type { Role } from '../../protocol/Role';
import { Button } from '../../shared/Button';
import { RoleBadge } from '../../shared/RoleBadge';
import { Toast } from '../../shared/Toast';
import styles from './Lobby.module.css';

const ROLES: Role[] = ['lamplighter', 'surveyor', 'dowser', 'timberer', 'herbalist', 'whistler'];
const DIFFICULTIES: Difficulty[] = ['calm', 'steady', 'ruthless'];

export function Lobby({ lobby }: { lobby: LobbyState }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const seat = useGame((state) => state.seat);
  const send = useGame((state) => state.send);
  const [copied, setCopied] = useState(false);
  const isHost = seat === lobby.host;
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
    <main className={styles.page}>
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
        <input readOnly value={invitation} aria-label={t('lobby.invite')} className={styles.link} />
        <Button look={copied ? 'plain' : 'primary'} onClick={() => void copy()}>
          <span aria-live="polite">{t(copied ? 'lobby.copied' : 'lobby.copy')}</span>
        </Button>
      </section>

      <section className={styles.crew} aria-labelledby="crew">
        <h2 id="crew">{t('lobby.crew', { count: lobby.players.length })}</h2>
        <ul>
          {lobby.players.map((player) => (
            <li key={player.seat} data-away={!player.connected}>
              <RoleBadge role={player.role} />
              <span className={styles.who}>
                <strong>{player.name}</strong>
                <span>
                  {[
                    t(`role.${player.role}.name`),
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
        <legend>{t('lobby.roles')}</legend>
        {ROLES.map((role) => {
          const holder = lobby.players.find((player) => player.role === role);
          const mine = holder?.seat === seat;
          return (
            <button
              key={role}
              type="button"
              className={styles.role}
              aria-pressed={mine}
              disabled={holder !== undefined && !mine}
              onClick={() => send({ type: 'pickRole', role })}
            >
              <RoleBadge role={role} />
              <span>
                <strong>{t(`role.${role}.name`)}</strong>
                <span className={styles.about}>
                  {holder && !mine
                    ? t('lobby.takenBy', { name: holder.name })
                    : t(`role.${role}.about`)}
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
    </main>
  );
}
