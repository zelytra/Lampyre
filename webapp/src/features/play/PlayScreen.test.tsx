import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useGame } from '../../game/store';
import { lobby, view } from '../../test/views';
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

test('the end says who was left behind', () => {
  const explorers = [
    { ...view().explorers[0], status: 'ascended' as const },
    { ...view().explorers[0], seat: 1, name: 'Bob', status: 'down' as const },
  ];
  const outcome = { type: 'victory', ascended: [0], lost: [1] } as const;
  const game = view({ explorers, outcome: { ...outcome, ascended: [0], lost: [1] } });
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game });
  show();
  const ending = screen.getByRole('alertdialog');
  expect(ending).toHaveTextContent("Bob n'est pas remonté");
});

test('the others are told where the room in hand is held, but not by those who watch', () => {
  const send = vi.fn();
  useGame.setState({ send });
  const pending = {
    enter: false,
    offers: [
      {
        room: { feature: 'gallery' as const, openings: 0b1111 },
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
