import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Event } from '../../protocol/Event';
import { explorer, lobby, option, tile, view } from '../../test/views';
import { TurnPanel } from './TurnPanel';

const HERE = { x: 0, y: 0 };
const EAST = { x: 1, y: 0 };
const END = option({ type: 'endTurn' });
const options = [
  option({ type: 'move', to: EAST }, { cost: 1, risk: 'prowlerAhead' }),
  option({ type: 'rope' }, { cost: 2, blocked: 'alreadyRoped', check: 4 }),
  END,
];
const tiles = [tile(), tile({ pos: EAST, feature: 'den' })];

function show(props: Partial<Parameters<typeof TurnPanel>[0]> = {}) {
  const onAct = vi.fn();
  const onSkip = vi.fn();
  render(
    <TurnPanel
      view={view({ tiles, options })}
      mine
      busy={false}
      journal={[]}
      lobby={lobby()}
      onAct={onAct}
      onSkip={onSkip}
      {...props}
    />,
  );
  return { onAct, onSkip };
}

test('an allowed action says its cost and its risk, and is played', async () => {
  const { onAct } = show();
  const move = screen.getByRole('button', { name: /Avancer\s: Tanière, est/ });
  expect(move).toHaveTextContent('1 action');
  expect(move).toHaveTextContent('il te mettrait à terre');
  await userEvent.click(move);
  expect(onAct).toHaveBeenCalledWith({ type: 'move', to: EAST });
});

test('a refused action says why, and does nothing', async () => {
  const { onAct } = show();
  const rope = screen.getByRole('button', { name: /Fixer une corde/ });
  expect(rope).toHaveTextContent('Une corde est déjà fixée');
  expect(rope).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(rope);
  expect(onAct).not.toHaveBeenCalled();
});

test('an action that calls for a roll says the face it needs', () => {
  const hide = (check: number | null) => option({ type: 'hide' }, { cost: 2, check });
  show({ view: view({ options: [hide(3), END] }) });
  expect(screen.getByRole('button', { name: /Se cacher/ })).toHaveTextContent('Dé : 3 ou plus');
});

test('hiding that cannot fail says so', () => {
  show({ view: view({ options: [option({ type: 'hide' }, { cost: 2 }), END] }) });
  expect(screen.getByRole('button', { name: /Se cacher/ })).toHaveTextContent('Réussite assurée');
});

test('the advice is explained and can be followed', async () => {
  const advice = { action: { type: 'move', to: EAST }, reason: 'reachSkylight' } as const;
  const { onAct } = show({ view: view({ tiles, options, advice }) });
  expect(screen.getByText(/La sortie est trouvée/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Suivre' }));
  expect(onAct).toHaveBeenCalledWith(advice.action);
});

test('the turn of another shows what they risk, and no button that is not ours', () => {
  const threats = [{ echo: 'flood' as const, at: HERE, certain: false, seats: [0] }];
  show({ mine: false, view: view({ tiles, options, threats }) });
  expect(screen.getByRole('heading', { name: 'Au tour de Ada' })).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByText(/Carte à craindre ici\s: Crue/)).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('%');
});

test('a prowler on its way is told apart from a card that may be drawn', () => {
  const threats = [{ echo: 'prowl' as const, at: HERE, certain: true, seats: [0] }];
  show({ view: view({ threats }) });
  expect(screen.getByText(/Un rôdeur arrive ici/)).toBeInTheDocument();
  expect(screen.queryByText(/Carte à craindre/)).not.toBeInTheDocument();
});

test('a player who leads several explorers is told which one plays', () => {
  const explorers = [explorer(), explorer({ seat: 1, role: 'diver' })];
  show({ view: view({ explorers, options }) });
  expect(screen.getByRole('heading', { name: /À toi\s: Garde du corps/ })).toBeInTheDocument();
});

test('healing oneself and healing a teammate are told apart', () => {
  const explorers = [
    explorer({ breath: 1 }),
    explorer({ seat: 1, player: 1, name: 'Bob', role: 'diver', breath: 1 }),
  ];
  const heals = [0, 1].map((seat) => option({ type: 'heal', seat }, { cost: 2 }));
  show({ view: view({ explorers, options: [...heals, END] }) });
  expect(screen.getByRole('button', { name: /Se soigner/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: /Soigner Bob/ })).toBeEnabled();
});

test('a fault shows the faces that bring it down', () => {
  const fault = tile({ feature: 'fault', breaks: [3, 4] });
  show({ view: view({ tiles: [fault], options }) });
  const faces = screen.getByText(/S'effondre si le dé donne/);
  expect(within(faces).getByRole('img', { name: '3' })).toBeInTheDocument();
  expect(within(faces).getByRole('img', { name: '4' })).toBeInTheDocument();
});

test('the phases of the round are told as they come', () => {
  const play = (...events: Event[]) => events.map((event, id) => ({ id, event }));
  const moves: Event = { type: 'prowlerMoved', id: 0, to: EAST };
  const card: Event = { type: 'echoDrawn', card: { echo: 'flood', twice: false } };
  const step = () =>
    screen.getAllByRole('listitem').find((item) => item.getAttribute('aria-current') === 'step');
  show();
  expect(step()).toHaveTextContent('Actions');
  document.body.replaceChildren();
  show({ busy: true, journal: play(moves) });
  expect(step()).toHaveTextContent('Rôdeurs');
  expect(screen.getByRole('heading', { name: 'Les rôdeurs avancent' })).toBeInTheDocument();
  document.body.replaceChildren();
  show({ busy: true, journal: play(moves, card) });
  expect(step()).toHaveTextContent('Danger');
});

test('whoever pushed on is told about the roll that waits, and the empty pile about the dark', () => {
  const turn = { ...view().turn, exerted: true };
  const end = option({ type: 'endTurn' }, { check: 4 });
  show({ view: view({ turn, cardsLeft: 0, options: [end] }) });
  expect(screen.getByText(/un jet de dé t'attend.*4 ou plus/)).toBeInTheDocument();
  expect(screen.getByText(/les lampes meurent/)).toBeInTheDocument();
});

test('the turn of an absent player can be skipped', async () => {
  const players = [{ ...lobby().players[0], connected: false }];
  const { onSkip } = show({ mine: false, lobby: lobby({ players }) });
  await userEvent.click(screen.getByRole('button', { name: /Passer le tour de Ada/ }));
  expect(onSkip).toHaveBeenCalled();
});

test('a room further away is told by the way that leads to it', () => {
  const to = { x: 2, y: -1 };
  const far = tile({ pos: to, feature: 'basin' });
  show({ view: view({ tiles: [tile(), far], options: [option({ type: 'run', to })] }) });
  expect(screen.getByRole('button', { name: /Courir\s: Bassin, 2 est, 1 nord/ })).toBeEnabled();
});

test('a prowler to drive off is told by the way that leads to it', () => {
  const prowlers = [{ id: 4, pos: { x: -1, y: 0 } }];
  show({ view: view({ prowlers, options: [option({ type: 'repel', prowler: 4 })] }) });
  expect(screen.getByRole('button', { name: /Chasser le rôdeur\s: ouest/ })).toBeEnabled();
});

test('under water, there is nothing to fear but the dark', () => {
  const explorers = [explorer({ role: 'diver', status: 'diving' })];
  show({ view: view({ explorers }) });
  expect(screen.getByText("Sous l'eau, rien ne peut t'atteindre.")).toBeInTheDocument();
});

test('an order is played by who gets it, for one action, or is let go', async () => {
  const explorers = [
    explorer({ role: 'leader' }),
    explorer({ seat: 1, player: 1, name: 'Bob', role: 'medic' }),
  ];
  const turn = { ...view().turn, actions: 1, ordered: 1, led: true };
  const ordered = [option({ type: 'heal', seat: 1 }, { cost: 1 }), option({ type: 'decline' })];
  const { onAct } = show({ view: view({ explorers, turn, options: ordered }) });
  expect(screen.getByRole('heading', { name: /Un ordre pour toi\s: Bob/ })).toBeInTheDocument();
  expect(screen.getByText('1 action restante')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Se soigner/ })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: "Laisser passer l'ordre" }));
  expect(onAct).toHaveBeenCalledWith({ type: 'decline' });
});

test('looking into the unknown and going in are two choices, whatever the exit', async () => {
  const unknown = [option({ type: 'explore' }), option({ type: 'reveal' })];
  const { onAct } = show({ view: view({ options: unknown }) });
  expect(screen.getByRole('button', { name: /^Explorer/ })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: /^Révéler/ }));
  expect(onAct).toHaveBeenCalledWith({ type: 'reveal' });
});
