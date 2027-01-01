import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { view } from '../../test/views';
import { EchoCard } from './EchoCard';

const drawn = { id: 4, event: { type: 'echoDrawn', echo: 'flood' } } as const;

test('there is no card before the first echo', () => {
  render(<EchoCard view={view()} cue={null} journal={[]} />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('a card is drawn, then stays in view for the whole turn', () => {
  const flooded = view({ echo: 'flood' });
  const { rerender } = render(<EchoCard view={flooded} cue={drawn} journal={[drawn]} />);
  const card = screen.getByRole('button', { name: /Événement en cours\s: Crue/ });
  expect(card).toHaveAttribute('data-stage', 'drawn');
  expect(screen.getByRole('status')).toHaveTextContent('Les bassins proches se remplissent');

  const moved = { id: 5, event: { type: 'turnStarted', seat: 0 } } as const;
  rerender(<EchoCard view={flooded} cue={moved} journal={[drawn, moved]} />);
  expect(screen.getByRole('button', { name: /Crue/ })).toBe(card);
  expect(card).toHaveAttribute('data-stage', 'kept');
});

test('the card is there when a player comes back', () => {
  render(<EchoCard view={view({ echo: 'spores' })} cue={null} journal={[]} />);
  expect(screen.getByRole('button', { name: /Spores/ })).toHaveAttribute('data-stage', 'kept');
});

test('the card can be read again in large', async () => {
  render(<EchoCard view={view({ echo: 'draft' })} cue={null} journal={[]} />);
  const card = screen.getByRole('button');
  await userEvent.click(card);
  expect(card).toHaveAttribute('data-stage', 'read');
  await userEvent.click(card);
  expect(card).toHaveAttribute('data-stage', 'kept');
});
