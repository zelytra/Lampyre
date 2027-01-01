import { render, screen } from '@testing-library/react';
import type { Event } from '../../protocol/Event';
import { view } from '../../test/views';
import { Reveal } from './Reveal';

const show = (event: Event) => render(<Reveal view={view()} cue={{ id: 1, event }} />);

test('a roll shows who rolls, why, the face and what comes of it', () => {
  show({ type: 'rolled', seat: 0, test: 'rope', die: 5, passed: true });
  const said = screen.getByRole('status');
  expect(said).toHaveTextContent(/Ada.*La corde.*Réussi/);
  expect(screen.getByRole('img', { name: /Dé\s: 5/ })).toHaveAttribute('data-face', '5');
});

test('a failed roll is told as such', () => {
  show({ type: 'rolled', seat: 0, test: 'dark', die: 2, passed: false });
  expect(screen.getByRole('status')).toHaveTextContent('Raté');
});

test('the die of a cave-in names the faults that fall', () => {
  show({ type: 'rumbled', die: 3 });
  expect(screen.getByRole('status')).toHaveTextContent("Ces failles s'effondrent");
  expect(screen.getByRole('img', { name: /Dé\s: 3/ })).toBeInTheDocument();
});

test('a new round is announced, and the rest is not', () => {
  const { rerender } = show({ type: 'roundStarted', round: 7, first: 0 });
  expect(screen.getByRole('status')).toHaveTextContent('Manche 7');
  rerender(<Reveal view={view()} cue={{ id: 2, event: { type: 'sporesSettled' } }} />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
