import { cleanup, render, screen } from '@testing-library/react';
import type { Tile } from '../../protocol/Tile';
import { tile } from '../../test/views';
import { RoomNote } from './RoomNote';

const note = (patch: Partial<Tile>, spores = false) => {
  render(<RoomNote tile={tile(patch)} spores={spores} />);
  return screen.getByRole('tooltip');
};

test('a room says its name and what it does', () => {
  expect(note({ feature: 'den' })).toHaveTextContent('TanièreUn rôdeur peut en sortir.');
});

test('a fault says which faces bring it down', () => {
  expect(note({ feature: 'fault', breaks: [2, 5] }).querySelectorAll('svg')).toHaveLength(2);
});

test('what has happened to the room is told too', () => {
  expect(note({ feature: 'basin' })).not.toHaveTextContent('Inondée');
  cleanup();
  expect(note({ feature: 'basin', flooded: true })).toHaveTextContent(/Inondée/);
});

test('a rope, a breach and stones are told', () => {
  const all = note({ feature: 'ledge', slope: 0, roped: true, blasted: 0b0010, rubble: true });
  expect(all).toHaveTextContent(/corde est fixée/);
  expect(all).toHaveTextContent(/paroi est percée/);
  expect(all).toHaveTextContent(/Éboulée/);
});

test('the gas is told in its rooms only, while it is out', () => {
  expect(note({ feature: 'spores' }, true)).toHaveTextContent(/Le gaz est là/);
  cleanup();
  expect(note({ feature: 'gallery' }, true)).not.toHaveTextContent(/Le gaz est là/);
});
