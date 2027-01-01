import { render, screen } from '@testing-library/react';
import type { Pending } from '../../protocol/Pending';
import { RoomPanel } from './RoomPanel';
import { useRoomChoice } from './useRoomChoice';

const HERE = { x: 0, y: 0 };
const drawn = (openings: number, rotations: number[]): Pending => ({
  enter: false,
  redrawn: false,
  offers: [
    {
      room: { feature: 'gallery', breaks: null, openings },
      spots: [{ at: { x: 1, y: 0 }, rotations }],
    },
  ],
});

function Panel({ pending }: { pending: Pending }) {
  const choice = useRoomChoice(pending, null, null);
  return (
    <RoomPanel
      pending={pending}
      from={HERE}
      choice={choice}
      playable
      player="Ada"
      redraw={undefined}
      redraws={0}
      refuse={false}
      onAct={() => undefined}
    />
  );
}

test('a room that can be turned has its two buttons', () => {
  render(<Panel pending={drawn(0b0101, [0, 2])} />);
  expect(screen.getByRole('button', { name: 'Tourner à droite' })).toBeInTheDocument();
  expect(screen.queryByText(/un seul sens/)).not.toBeInTheDocument();
});

test('a dead end says why it cannot be turned', () => {
  render(<Panel pending={drawn(0b0001, [2])} />);
  expect(screen.queryByRole('button', { name: /Tourner/ })).not.toBeInTheDocument();
  expect(screen.getByText(/s'ouvrir sur ta salle.*un seul sens/)).toBeInTheDocument();
  expect(screen.queryByText(/Choisis sa place et son sens/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Poser ici' })).toBeEnabled();
});
