import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useGame } from '../../game/store';
import { explorer, lobby, view } from '../../test/views';
import PlayScreen from './PlayScreen';

const show = () =>
  render(
    <MemoryRouter>
      <PlayScreen />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.setItem('lampyre:help-seen', 'yes');
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: view() });
});

test('without WebGL the game is still played with the buttons', () => {
  show();
  expect(screen.getByText(/n'affiche pas la 3D/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Finir le tour' })).toBeEnabled();
});

test('the help opens by itself the first time only', () => {
  localStorage.removeItem('lampyre:help-seen');
  show();
  expect(screen.getByRole('dialog', { name: 'Comment on joue' })).toBeInTheDocument();
});

test('a browser whose scrollTo returns a promise can leave the screen', () => {
  Element.prototype.scrollTo = (() => Promise.resolve()) as never;
  const { unmount } = show();
  expect(unmount).not.toThrow();
});

test('the end gives the medal and says who was left behind', () => {
  const explorers = [explorer(), explorer({ seat: 1, player: 1, name: 'Bob', status: 'down' })];
  const outcome = { type: 'victory' as const, medal: 'silver' as const, out: [0], lost: [1] };
  const game = view({ explorers, outcome });
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game });
  show();
  const ending = screen.getByRole('alertdialog');
  expect(ending).toHaveTextContent("Médaille d'argent. Bob n'est pas sorti");
});

test('a player acts for each of the explorers they lead', () => {
  const explorers = [explorer(), explorer({ seat: 1, role: 'diver' })];
  const turn = { ...view().turn, seat: 1 };
  const game = view({ explorers, turn });
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game });
  show();
  expect(screen.getByRole('button', { name: 'Finir le tour' })).toBeEnabled();
});

test('the others are told where the room in hand is held, but not by those who watch', () => {
  const send = vi.fn();
  useGame.setState({ send });
  const pending = {
    enter: false,
    redrawn: false,
    offers: [
      {
        room: { feature: 'gallery' as const, openings: 0b1111, breaks: null },
        spots: [
          { at: { x: 1, y: 0 }, rotations: [0, 1] },
          { at: { x: 0, y: 1 }, rotations: [0, 1] },
        ],
      },
    ],
  };
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: view({ pending }) });
  const { unmount } = show();
  const hold = { offer: 0, at: { x: 1, y: 0 }, rotation: 0 };
  expect(send).toHaveBeenLastCalledWith({ type: 'hold', hold });
  fireEvent.click(screen.getByRole('button', { name: 'Tourner à droite' }));
  expect(send).toHaveBeenLastCalledWith({ type: 'hold', hold: { ...hold, rotation: 1 } });
  unmount();

  send.mockClear();
  useGame.getState().receive({ type: 'welcome', seat: 1, lobby: lobby(), game: view({ pending }) });
  show();
  expect(send).not.toHaveBeenCalled();
});
