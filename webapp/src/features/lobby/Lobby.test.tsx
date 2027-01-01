import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { useGame } from '../../game/store';
import type { Lobby as LobbyState } from '../../protocol/Lobby';
import { lobby } from '../../test/views';
import { Lobby } from './Lobby';

const ada = lobby().players[0];

function show(state: LobbyState) {
  const send = vi.fn();
  useGame.setState({ seat: 0, send });
  render(
    <MemoryRouter>
      <Lobby lobby={state} />
    </MemoryRouter>,
  );
  return send;
}

const role = (name: RegExp) => screen.getByRole('button', { name });
const card = (name: RegExp) => screen.getByRole('group', { name });
const scenes = () => document.querySelectorAll('[data-scene]');

test('a player alone leads the whole team, and can still add to it', async () => {
  const roles = ['bodyguard', 'diver', 'medic', 'engineer'] as const;
  const send = show(
    lobby({ players: [{ ...ada, roles: [...roles] }], rolesEach: { min: 4, max: 6 } }),
  );
  expect(screen.getByText(/de 4 à 6 explorateurs/)).toBeInTheDocument();
  expect(role(/Plongeur/)).toHaveAttribute('aria-pressed', 'true');
  expect(role(/Géologue/)).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(role(/Géologue/));
  expect(send).toHaveBeenCalledWith({ type: 'pickRole', role: 'geologist' });
});

test('an explorer the team cannot do without is not given back', async () => {
  const state = lobby({ players: [ada, { ...ada, seat: 1, name: 'Bob', roles: ['diver'] }] });
  const send = show({ ...state, rolesEach: { min: 1, max: 1 } });
  await userEvent.click(role(/Garde du corps/));
  expect(send).not.toHaveBeenCalled();
  expect(role(/Plongeur.*Pris par Bob/)).toBeDisabled();
});

test('each player sees how many explorers they lead', () => {
  const players = [
    { ...ada, roles: ['bodyguard' as const, 'geologist' as const] },
    { ...ada, seat: 1, name: 'Bob', roles: ['diver' as const, 'engineer' as const] },
  ];
  show(lobby({ players, rolesEach: { min: 2, max: 2 } }));
  expect(screen.getByText(/chacun en mène 2/)).toBeInTheDocument();
  expect(screen.getByText("Garde du corps, Géologue, toi, Chef d'expédition")).toBeInTheDocument();
});

test('there are eight explorers to choose from, and how many lives each has', () => {
  show(lobby());
  const names = [
    'Plongeur',
    'Éclaireur',
    'Géologue',
    'Ingénieur',
    'Grimpeur',
    'Médecin',
    'Garde du corps',
    'Leader',
  ];
  for (const name of names) {
    const lives = name === 'Garde du corps' ? 5 : 3;
    expect(card(new RegExp(`^${name}`))).toHaveTextContent(`${name} ${lives} points de vie`);
  }
});

test('the card of an explorer tells their powers, and what each takes', () => {
  show(lobby({ players: [ada, { ...ada, seat: 1, name: 'Bob', roles: ['medic'] }] }));
  const climber = card(/^Grimpeur/);
  expect(climber).toHaveTextContent(/Fixer une corde.*1 action.*sans lancer le dé/);
  expect(climber).toHaveTextContent(/Agile.*Toujours.*rétrécissement/);
  // Whoever reads a card that somebody else has taken still wants to know what it does.
  expect(card(/^Médecin/)).toHaveTextContent(/Foncer.*2 salles.*Pris par Bob/);
});

test('the cards tell whom a prowler prefers', () => {
  show(lobby());
  expect(screen.getByText(/À distance égale/)).toBeInTheDocument();
  expect(card(/^Plongeur/)).toHaveTextContent('Rang 1');
  expect(card(/^Éclaireur/)).toHaveTextContent('Jamais visé');
  expect(card(/^Leader/)).toHaveTextContent('Rang 8');
});

test('a power is played on the card when one clicks it, and nobody is chosen by that', async () => {
  const send = show(lobby());
  expect(scenes()).toHaveLength(0);
  const rope = role(/^Fixer une corde/);
  expect(rope).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(rope);
  expect(rope).toHaveAttribute('aria-pressed', 'true');
  expect(card(/^Grimpeur/).querySelector('[data-scene]')).toHaveAttribute('data-scene', 'first');
  expect(send).not.toHaveBeenCalled();
});

test('the other power of a card takes its place, and a second click gives the pawn back', async () => {
  show(lobby());
  await userEvent.click(role(/^Fixer une corde/));
  await userEvent.click(role(/^Agile/));
  expect(scenes()).toHaveLength(1);
  expect(scenes()[0]).toHaveAttribute('data-scene', 'second');
  expect(role(/^Fixer une corde/)).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(role(/^Agile/));
  expect(scenes()).toHaveLength(0);
});

test('the powers of an explorer that somebody has taken can be seen too', async () => {
  show(lobby({ players: [ada, { ...ada, seat: 1, name: 'Bob', roles: ['medic'] }] }));
  expect(role(/^Médecin/)).toBeDisabled();
  await userEvent.click(role(/^Foncer/));
  expect(card(/^Médecin/).querySelector('[data-scene]')).toBeInTheDocument();
});

test('the camp says that a power can be clicked', () => {
  show(lobby());
  expect(screen.getByText(/Touche un pouvoir/)).toBeInTheDocument();
});
