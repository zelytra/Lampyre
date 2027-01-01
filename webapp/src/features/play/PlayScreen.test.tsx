import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useGame } from '../../game/store';
import type { Outcome } from '../../protocol/Outcome';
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

test('the tutorial is one press away during a game', () => {
  show();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Tuto' }));
  expect(screen.getByRole('dialog', { name: 'Comment on joue' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('a browser whose scrollTo returns a promise can leave the screen', () => {
  Element.prototype.scrollTo = (() => Promise.resolve()) as never;
  const { unmount } = show();
  expect(unmount).not.toThrow();
});

describe('the end', () => {
  const explorers = [explorer(), explorer({ seat: 1, player: 1, name: 'Bob', status: 'down' })];
  const end = (outcome: Outcome) => {
    const turn = { ...view().turn, round: 12 };
    const game = view({ explorers, outcome, turn });
    useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game });
    show();
    return within(screen.getByRole('alertdialog'));
  };

  it('gives the medal and says who was left behind', () => {
    const ending = end({ type: 'victory', medal: 'silver', out: [0], lost: [1] });
    expect(ending.getByText('Victoire')).toBeInTheDocument();
    expect(ending.getByRole('heading', { name: "Médaille d'argent" })).toBeInTheDocument();
    expect(ending.getByText(/Bob n'est pas sorti/)).toBeInTheDocument();
    expect(ending.getByText('12 manches')).toBeInTheDocument();
  });

  it('shows the medal among the four endings there are, and what each of them takes', () => {
    const ending = end({ type: 'victory', medal: 'silver', out: [0], lost: [1] });
    const steps = within(ending.getByRole('list', { name: 'Les quatre fins' }));
    expect(steps.getAllByRole('listitem').map((step) => step.textContent)).toEqual([
      'OrAucun abandonné',
      'Argent1 abandonné',
      'Bronze2 abandonnés',
      'Défaite3 ou plus',
    ]);
    expect(steps.getByText('Argent').closest('li')).toHaveAttribute('aria-current', 'true');
  });

  it('calls everybody, out or not', () => {
    const ending = end({ type: 'victory', medal: 'silver', out: [0], lost: [1] });
    const crew = within(ending.getByRole('list', { name: "L'appel" })).getAllByRole('listitem');
    expect(crew[0]).toHaveTextContent(/Ada.*Sorti/);
    expect(crew[1]).toHaveTextContent(/Bob.*Abandonné/);
  });

  it('says when the game is lost', () => {
    const ending = end({ type: 'defeat', out: [], lost: [0, 1] });
    expect(ending.getByRole('heading', { name: 'Le gouffre vous a pris' })).toBeInTheDocument();
    const steps = within(ending.getByRole('list', { name: 'Les quatre fins' }));
    const reached = steps.getByText('Défaite').closest('li');
    expect(reached).toHaveAttribute('aria-current', 'true');
    expect(ending.queryByText('Victoire')).not.toBeInTheDocument();
  });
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
