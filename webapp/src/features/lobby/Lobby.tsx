import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useGame } from '../../game/store';
import { forgetTicket } from '../../net/tickets';
import type { Difficulty } from '../../protocol/Difficulty';
import type { Lobby as LobbyState } from '../../protocol/Lobby';
import { Button } from '../../shared/Button';
import { Letters } from '../../shared/Letters';
import { Panel, Picture } from '../../shared/Panel';
import { Tabletop } from '../../shared/Tabletop';
import { Pawn } from '../../shared/Pawn';
import { ROLES } from '../../shared/roles';
import { Toast } from '../../shared/Toast';
import banner from '../../styles/banner.module.css';
import fields from '../../styles/fields.module.css';
import styles from './Lobby.module.css';
import { RoleCard } from '../../shared/RoleCard';

const DIFFICULTIES: Difficulty[] = ['calm', 'steady', 'ruthless'];
const LOOK = {
  calm: { sign: 'exit', tint: '#2b9ccc', seed: 5 },
  steady: { sign: 'night', tint: '#6a5acb', seed: 9 },
  ruthless: { sign: 'prowler', tint: '#c23a30', seed: 12 },
} as const;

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
    <Tabletop view="far" className={styles.page}>
      <header className={styles.header}>
        <h1 className={banner.banner}>{t('lobby.title')}</h1>
        <Button look="quiet" onClick={leave}>
          {t('lobby.leave')}
        </Button>
      </header>

      <section aria-labelledby="invite">
        <Panel id="invite" title={t('lobby.invite')} sign="order" tint="#2b9ccc" seed={14}>
          <p className={styles.hint}>{t('lobby.inviteHint')}</p>
          <Letters>{lobby.code}</Letters>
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
        </Panel>
      </section>

      <section className={styles.crew} aria-labelledby="crew">
        <Panel
          id="crew"
          title={t('lobby.crew', { count: lobby.players.length })}
          sign="gallery"
          tint="#2f9a86"
          seed={31}
        >
          <ul>
            {lobby.players.map((player) => (
              <li key={player.seat} data-away={!player.connected}>
                <span className={styles.badges}>
                  {player.roles.map((role) => (
                    <Pawn key={role} role={role} />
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
        </Panel>
      </section>

      <fieldset className={styles.roles}>
        <legend className={banner.banner}>{t(max > 1 ? 'lobby.roles' : 'lobby.role')}</legend>
        {max > min && <p className={styles.about}>{t('lobby.alone', { min, max })}</p>}
        {max === min && max > 1 && (
          <p className={styles.about}>
            {t('lobby.each', { count: max, players: lobby.players.length })}
          </p>
        )}
        <p className={styles.about}>{t('lobby.rankHint')}</p>
        <p className={styles.about}>{t('lobby.powerHint')}</p>
        <div className={styles.deck}>
          {ROLES.map((role) => {
            const chosen = mine.includes(role);
            const holder = lobby.players.find((player) => player.roles.includes(role));
            return (
              <RoleCard
                key={role}
                role={role}
                chosen={chosen}
                holder={chosen ? undefined : holder?.name}
                onPick={() => {
                  // The team would be too small without them: another one has to take their place.
                  if (!chosen || mine.length > min) send({ type: 'pickRole', role });
                }}
              />
            );
          })}
        </div>
      </fieldset>

      <fieldset className={styles.difficulties} disabled={!isHost}>
        <legend className={banner.banner}>{t('lobby.difficulty')}</legend>
        {DIFFICULTIES.map((difficulty) => (
          <label key={difficulty} data-checked={lobby.difficulty === difficulty}>
            <input
              type="radio"
              name="difficulty"
              checked={lobby.difficulty === difficulty}
              onChange={() => send({ type: 'setDifficulty', difficulty })}
            />
            <Picture {...LOOK[difficulty]} className={styles.picture} />
            <strong className={styles.level}>{t(`difficulty.${difficulty}.name`)}</strong>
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
    </Tabletop>
  );
}
