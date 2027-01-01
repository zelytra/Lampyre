import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useGame } from '../../game/store';
import { findTicket, saveTicket } from '../../net/tickets';
import type { Ticket } from '../../protocol/Ticket';
import { Tabletop } from '../../shared/Tabletop';
import { JoinForm } from './JoinForm';
import styles from './Session.module.css';

// The 3D engine is most of the bundle: it is fetched with the lobby on screen, not before.
const loadPlay = () => import('../play/PlayScreen');
const PlayScreen = lazy(loadPlay);
// The camp comes while the connection opens: the home page has no use for it.
const loadLobby = () => import('./Lobby');
const Lobby = lazy(() => loadLobby().then((module) => ({ default: module.Lobby })));

/** One address for the whole life of an expedition: joining, gathering, playing. */
export function SessionPage() {
  const code = (useParams().code ?? '').toUpperCase();
  const [ticket, setTicket] = useState<Ticket | null>(() => findTicket(code));
  if (!ticket || ticket.code !== code) {
    return (
      <JoinForm
        code={code}
        onJoined={(joined) => {
          saveTicket(joined);
          setTicket(joined);
        }}
      />
    );
  }
  return <Expedition ticket={ticket} />;
}

function Expedition({ ticket }: { ticket: Ticket }) {
  const { t } = useTranslation();
  const join = useGame((state) => state.join);
  const gone = useGame((state) => state.gone);
  const link = useGame((state) => state.link);
  const lobby = useGame((state) => state.lobby);
  const playing = useGame((state) => state.shown !== null);

  useEffect(() => join(ticket), [join, ticket]);
  useEffect(() => void loadLobby().then(loadPlay), []);

  if (gone) {
    return (
      <Tabletop className={styles.notice}>
        <div className={styles.note}>
          <p>{t('link.gone')}</p>
          <Link to="/">{t('join.back')}</Link>
        </div>
      </Tabletop>
    );
  }
  if (!lobby) {
    return (
      <Tabletop className={styles.notice}>
        <div className={styles.note}>
          <p role="status">{t(link === 'lost' ? 'link.lost' : 'link.connecting')}</p>
        </div>
      </Tabletop>
    );
  }
  const loading = (
    <Tabletop className={styles.notice}>
      <div className={styles.note}>
        <p role="status">{t('app.loading')}</p>
      </div>
    </Tabletop>
  );
  return (
    <>
      {link !== 'open' && (
        <p role="status" className={styles.lost}>
          {t('link.lost')}
        </p>
      )}
      <Suspense fallback={loading}>{playing ? <PlayScreen /> : <Lobby lobby={lobby} />}</Suspense>
    </>
  );
}
