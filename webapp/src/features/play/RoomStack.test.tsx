import { render, screen } from '@testing-library/react';
import { tile, view } from '../../test/views';
import { RoomStack } from './RoomStack';

const layers = () => document.querySelectorAll('[data-layer]');
const last = () => document.querySelectorAll('[data-layer="last"]');

test('the pile has one layer for each room left, and tells it in words', () => {
  render(<RoomStack view={view({ roomsLeft: 42 })} />);
  expect(layers()).toHaveLength(42);
  expect(screen.getByRole('img', { name: /42 sur 65/ })).toBeInTheDocument();
});

test('the last rooms stand out for as long as the way out hides there', () => {
  const { rerender } = render(<RoomStack view={view({ roomsLeft: 42 })} />);
  expect(last()).toHaveLength(6);
  expect(screen.queryByText(/sortie est proche/)).not.toBeInTheDocument();
  rerender(<RoomStack view={view({ roomsLeft: 3 })} />);
  expect(last()).toHaveLength(3);
  expect(screen.getByText(/sortie est proche/)).toBeInTheDocument();
  rerender(<RoomStack view={view({ roomsLeft: 2, tiles: [tile({ feature: 'skylight' })] })} />);
  expect(last()).toHaveLength(0);
  expect(screen.queryByText(/sortie est proche/)).not.toBeInTheDocument();
});

test('an empty stack is told too', () => {
  render(<RoomStack view={view({ roomsLeft: 0 })} />);
  expect(layers()).toHaveLength(0);
  expect(screen.getByRole('img', { name: /0 sur 65/ })).toBeInTheDocument();
});

test('the room the geologist keeps is shown face up', () => {
  const kept = { feature: 'basin' as const, openings: 0b0101, breaks: null };
  render(<RoomStack view={view({ kept })} />);
  expect(screen.getByRole('img', { name: /En réserve\s: Bassin/ })).toBeInTheDocument();
});
