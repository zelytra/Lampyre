import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useGame } from '../../game/store';
import type { BoardProps } from '../../scene/Board';
import { lobby, view } from '../../test/views';
import PlayScreen from './PlayScreen';

/** Stands for the 3D, which needs WebGL: it says when the table is there to be seen. */
vi.mock('../../scene/Board', () => ({
  Board: ({ setting, onShown }: BoardProps) => (
    <button onClick={onShown}>{`board ${setting ? 'setting' : 'ready'}`}</button>
  ),
}));

beforeEach(() => {
  vi.useFakeTimers();
  // There is a board, as far as the screen can tell, and nothing to print the cards with.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) =>
    kind === '2d' ? null : {}) as never);
  localStorage.removeItem('lampyre:help-seen');
  const { receive } = useGame.getState();
  receive({ type: 'welcome', seat: 0, lobby: lobby({ phase: 'gathering' }), game: null });
  receive({ type: 'update', events: [], view: view() });
  render(
    <MemoryRouter>
      <PlayScreen />
    </MemoryRouter>,
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test('the opening can be skipped, and the help waits for it', async () => {
  expect(screen.getByText(/^Les pions prennent place/)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Finir le tour' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Passer' }));
  await later(0);
  expect(screen.getByText('board ready')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Comment on joue' })).toBeInTheDocument();
  expect(screen.queryByText('Passer')).not.toBeInTheDocument();
});

test('the game begins once the pieces are on the table', async () => {
  fireEvent.click(screen.getByText('board setting'));
  await later(2000);
  expect(screen.getByText('board setting')).toBeInTheDocument();
  await later(1000);
  expect(screen.getByText('board ready')).toBeInTheDocument();
});

test('the pieces wait for the table to be seen', async () => {
  await later(5000);
  expect(screen.getByText('board setting')).toBeInTheDocument();
});
