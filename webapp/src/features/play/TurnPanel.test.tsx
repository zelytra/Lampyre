import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActionOption } from '../../protocol/ActionOption';
import { lobby, tile, view } from '../../test/views';
import { TurnPanel } from './TurnPanel';

const EAST = { x: 1, y: 0 };
const options: ActionOption[] = [
  { action: { type: 'move', to: EAST }, cost: 1, blocked: null, risk: 'prowlerAhead' },
  { action: { type: 'lightHearth' }, cost: 2, blocked: 'notOnHearth', risk: null },
  { action: { type: 'endTurn' }, cost: 0, blocked: null, risk: null },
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
  expect(move).toHaveTextContent('Un rôdeur est là');
  await userEvent.click(move);
  expect(onAct).toHaveBeenCalledWith({ type: 'move', to: EAST });
});

test('a refused action says why, and does nothing', async () => {
  const { onAct } = show();
  const light = screen.getByRole('button', { name: /Allumer le foyer/ });
  expect(light).toHaveTextContent("Tu n'es pas sur un foyer");
  expect(light).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(light);
  expect(onAct).not.toHaveBeenCalled();
});

test('the advice is explained and can be followed', async () => {
  const advice = { action: { type: 'move', to: EAST }, reason: 'reachSkylight' } as const;
  const { onAct } = show({ view: view({ tiles, options, advice }) });
  expect(screen.getByText(/La sortie est trouvée/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Suivre' }));
  expect(onAct).toHaveBeenCalledWith(advice.action);
});

test('the turn of another shows what they risk, and no button that is not ours', () => {
  const threats = [{ echo: 'tremor', at: { x: 0, y: 0 }, shielded: false } as const];
  show({ mine: false, view: view({ tiles, options, threats: [...threats] }) });
  expect(screen.getByRole('heading', { name: 'Au tour de Ada' })).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByText(/menace Ada ici\s: Secousse/)).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('%');
});

test('a hearth that burns no longer asks to be lit', () => {
  show({ view: view({ tiles: [tile({ feature: 'hearth', burning: true })], options }) });
  expect(screen.getByText(/Il brûle/)).toBeInTheDocument();
  expect(screen.queryByText(/Une fois rallumé/)).not.toBeInTheDocument();
});

test('the turn of an absent player can be skipped', async () => {
  const players = [{ seat: 0, name: 'Ada', role: 'whistler', connected: false } as const];
  const { onSkip } = show({ mine: false, lobby: lobby({ players }) });
  await userEvent.click(screen.getByRole('button', { name: /Passer le tour de Ada/ }));
  expect(onSkip).toHaveBeenCalled();
});

test('a room further away is told by the way that leads to it', () => {
  const to = { x: 2, y: -1 };
  const run: ActionOption = { action: { type: 'run', to }, cost: 2, blocked: null, risk: null };
  const far = tile({ pos: to, feature: 'basin' });
  show({ view: view({ tiles: [tile(), far], options: [run] }) });
  expect(screen.getByRole('button', { name: /Courir\s: Bassin, 2 est, 1 nord/ })).toBeEnabled();
});

test('looking into the unknown and going in are two choices, whatever the exit', async () => {
  const unknown = (type: 'explore' | 'reveal'): ActionOption => ({
    action: { type },
    cost: 1,
    blocked: null,
    risk: null,
  });
  const { onAct } = show({ view: view({ options: [unknown('explore'), unknown('reveal')] }) });
  expect(screen.getByRole('button', { name: /^Explorer/ })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: /^Révéler/ }));
  expect(onAct).toHaveBeenCalledWith({ type: 'reveal' });
});
