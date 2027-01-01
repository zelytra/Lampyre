import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Echo } from '../../protocol/Echo';
import { view } from '../../test/views';
import { EchoCard } from './EchoCard';

const once = (echo: Echo) => ({ echo, twice: false });
const drawn = { id: 4, event: { type: 'echoDrawn', card: once('flood') } } as const;

test('there is no card before the first danger', () => {
  render(<EchoCard view={view()} cue={null} />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('a card is drawn, then stays in view for the whole round', () => {
  const flooded = view({ card: once('flood') });
  const { rerender } = render(<EchoCard view={flooded} cue={drawn} />);
  const card = screen.getByRole('button', { name: /Événement en cours\s: Crue/ });
  expect(card).toHaveAttribute('data-stage', 'drawn');
  expect(screen.getByRole('status')).toHaveTextContent('Tous les bassins');

  const later = { id: 90, event: { type: 'turnStarted', seat: 2 } } as const;
  rerender(<EchoCard view={flooded} cue={later} />);
  // The same element: a new one would be turned over again.
  expect(screen.getByRole('button', { name: /Crue/ })).toBe(card);
  expect(card).toHaveAttribute('data-stage', 'kept');
});

test('the card is there when a player comes back', () => {
  render(<EchoCard view={view({ card: once('spores') })} cue={null} />);
  expect(screen.getByRole('button', { name: /Spores/ })).toHaveAttribute('data-stage', 'kept');
});

test('a double card says that it strikes twice', () => {
  const card = { echo: 'tremor', twice: true } as const;
  render(<EchoCard view={view({ card })} cue={null} />);
  expect(screen.getByRole('button')).toHaveTextContent('×2');
  expect(screen.getByRole('status')).toHaveTextContent('Deux fois de suite');
});

test('the card can be read again in large', async () => {
  render(<EchoCard view={view({ card: once('dark') })} cue={null} />);
  const card = screen.getByRole('button');
  await userEvent.click(card);
  expect(card).toHaveAttribute('data-stage', 'read');
  await userEvent.click(card);
  expect(card).toHaveAttribute('data-stage', 'kept');
});
