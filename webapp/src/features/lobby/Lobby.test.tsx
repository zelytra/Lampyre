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

test('a player alone leads the whole team, and can still add to it', async () => {
  const roles = ['biologist', 'diver', 'rescuer', 'engineer'] as const;
  const send = show(
    lobby({ players: [{ ...ada, roles: [...roles] }], rolesEach: { min: 4, max: 6 } }),
  );
  expect(screen.getByText(/de 4 à 6 explorateurs/)).toBeInTheDocument();
  expect(role(/Plongeuse/)).toHaveAttribute('aria-pressed', 'true');
  expect(role(/Géologue/)).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(role(/Géologue/));
  expect(send).toHaveBeenCalledWith({ type: 'pickRole', role: 'geologist' });
});

test('an explorer the team cannot do without is not given back', async () => {
  const state = lobby({ players: [ada, { ...ada, seat: 1, name: 'Bob', roles: ['diver'] }] });
  const send = show({ ...state, rolesEach: { min: 1, max: 1 } });
  await userEvent.click(role(/Biologiste/));
  expect(send).not.toHaveBeenCalled();
  expect(role(/Plongeuse.*Pris par Bob/)).toBeDisabled();
});

test('each player sees how many explorers they lead', () => {
  const players = [
    { ...ada, roles: ['biologist' as const, 'geologist' as const] },
    { ...ada, seat: 1, name: 'Bob', roles: ['diver' as const, 'engineer' as const] },
  ];
  show(lobby({ players, rolesEach: { min: 2, max: 2 } }));
  expect(screen.getByText(/chacun en mène 2/)).toBeInTheDocument();
  expect(screen.getByText("Biologiste, Géologue, toi, Chef d'expédition")).toBeInTheDocument();
});
