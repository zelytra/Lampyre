import { render, screen } from '@testing-library/react';
import type { Role } from '../../protocol/Role';
import { explorer, lobby, tile, view } from '../../test/views';
import { Crew } from './Crew';

const ROLES: Role[] = ['bodyguard', 'diver', 'medic', 'engineer'];
const explorers = ROLES.map((role, seat) =>
  explorer({ seat, role, player: seat % 2, name: ['Ada', 'Bob'][seat % 2] }),
);
const turn = { ...view().turn, first: 2, seat: 3 };
const rows = () => screen.getAllByRole('listitem').map(({ textContent }) => textContent);

test('the team is listed in the order of the round, from whoever opens it', () => {
  render(<Crew view={view({ explorers, turn })} lobby={lobby()} you={0} />);
  expect(rows().map((row) => row?.split(',')[0])).toEqual([
    'Médecin (Ada)toi',
    'Ingénieur (Bob) 0 charge',
    'Garde du corps (Ada)toi',
    'Plongeur (Bob)',
  ]);
  expect(rows()[0]).toContain('ouvre la manche');
  expect(screen.getAllByRole('listitem')[1]).toHaveAttribute('aria-current', 'true');
});

test('what happened to each of them is told', () => {
  const exit = { x: 4, y: 0 };
  const team = [
    { ...explorers[0], status: 'down' as const },
    { ...explorers[1], status: 'taken' as const },
    { ...explorers[2], hidden: true },
    { ...explorers[3], pos: exit },
  ];
  const tiles = [tile(), tile({ pos: exit, feature: 'skylight' })];
  const started = { ...turn, first: 0 };
  render(<Crew view={view({ explorers: team, tiles, turn: started })} lobby={lobby()} you={0} />);
  const told = ['à terre', 'emporté', 'caché', 'sur la sortie'];
  for (const [index, state] of told.entries()) expect(rows()[index]).toContain(state);
});

test('whoever got an order is the one who plays, and a diver is under water', () => {
  const team = [
    explorers[0],
    { ...explorers[1], status: 'diving' as const },
    ...explorers.slice(2),
  ];
  const order = { ...turn, first: 0, seat: 3, ordered: 2 };
  render(<Crew view={view({ explorers: team, turn: order })} lobby={lobby()} you={0} />);
  const current = screen.getAllByRole('listitem').map((row) => row.getAttribute('aria-current'));
  expect(current).toEqual(['false', 'false', 'true', 'false']);
  expect(rows()[1]).toContain("sous l'eau");
});

test('what the engineer and the scout have left is told beside them', () => {
  const team = [
    explorer({ name: 'Ada', role: 'engineer' }),
    explorer({ seat: 1, player: 1, name: 'Bob', role: 'scout' }),
    explorer({ seat: 2, player: 2, name: 'Cleo', role: 'medic' }),
  ];
  const state = view({ explorers: team, charges: 2, redraws: 1 });
  render(<Crew view={state} lobby={lobby()} you={0} />);
  const [engineer, scout, medic] = rows();
  expect(engineer).toContain('2 charges');
  expect(scout).toContain('1 refus possible');
  expect(medic).not.toMatch(/charge|refus/);
});
