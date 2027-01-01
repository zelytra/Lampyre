import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useGame } from '../../game/store';
import { findTicket, saveTicket } from '../../net/tickets';
import type { Ticket } from '../../protocol/Ticket';
import { Cave } from '../../shared/Cave';
import { JoinForm } from './JoinForm';
import { Lobby } from './Lobby';
import styles from './Session.module.css';

// The 3D engine is most of the bundle: it is fetched with the lobby on screen, not before.
const loadPlay = () => import('../play/PlayScreen');
const PlayScreen = lazy(loadPlay);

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
  useEffect(() => void loadPlay(), []);

  if (gone) {
    return (
      <Cave className={styles.notice}>
        <p>{t('link.gone')}</p>
        <Link to="/">{t('join.back')}</Link>
      </Cave>
    );
  }
  if (!lobby) {
    return (
      <Cave className={styles.notice}>
        <p role="status">{t(link === 'lost' ? 'link.lost' : 'link.connecting')}</p>
      </Cave>
    );
  }
  return (
    <>
      {link !== 'open' && (
        <p role="status" className={styles.lost}>
          {t('link.lost')}
        </p>
      )}
      {playing ? (
        <Suspense
          fallback={
            <Cave className={styles.notice}>
              <p role="status">{t('app.loading')}</p>
            </Cave>
          }
        >
          <PlayScreen />
        </Suspense>
      ) : (
        <Lobby lobby={lobby} />
      )}
    </>
  );
}
