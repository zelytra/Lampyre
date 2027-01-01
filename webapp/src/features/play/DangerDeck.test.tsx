import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { view } from '../../test/views';
import { DangerDeck } from './DangerDeck';

const flood = view({ card: { echo: 'flood', twice: false } });
const sheet = () => screen.queryByRole('dialog', { name: 'Antisèche des dangers' });

test('the cheat sheet tells what every danger does, and which one is in force', async () => {
  render(<DangerDeck view={flood} cue={null} />);
  expect(sheet()).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Antisèche' }));
  const dangers = within(sheet()!).getAllByRole('listitem');
  expect(dangers.map((danger) => danger.querySelector('strong')?.textContent)).toEqual([
    'Secousse',
    'Crue',
    'Gaz',
    'Éboulement',
    'Rôde',
    'Nuit noire',
  ]);
  expect(dangers[1]).toHaveAttribute('aria-current', 'true');
  expect(dangers[1]).toHaveTextContent(/En cours.*Tous les bassins/);
  expect(dangers[0]).not.toHaveTextContent('En cours');
  await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
  expect(sheet()).not.toBeInTheDocument();
});

test('it is there before the first card, with nothing in force', async () => {
  render(<DangerDeck view={view()} cue={null} />);
  await userEvent.click(screen.getByRole('button', { name: 'Antisèche' }));
  expect(within(sheet()!).queryByText('En cours')).not.toBeInTheDocument();
});

test('the mouse on the card in play opens it, without having to press', async () => {
  render(<DangerDeck view={flood} cue={null} />);
  const card = screen.getByRole('button', { name: /Crue/ });
  await userEvent.hover(card);
  await waitFor(() => expect(sheet()).toBeInTheDocument());
  await userEvent.unhover(card);
  await waitFor(() => expect(sheet()).not.toBeInTheDocument());
});
