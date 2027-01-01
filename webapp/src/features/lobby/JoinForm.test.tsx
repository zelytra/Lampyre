import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { lobby } from '../../test/views';
import { JoinForm } from './JoinForm';

const answer = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function show(onJoined = vi.fn()) {
  render(
    <MemoryRouter>
      <JoinForm code="ABC347" onJoined={onJoined} />
    </MemoryRouter>,
  );
  return onJoined;
}

afterEach(() => vi.unstubAllGlobals());

test('an invitation says who is waiting, and takes a seat', async () => {
  const ticket = { code: 'ABC347', seat: 1, token: 'secret' };
  const fetch = vi
    .fn()
    .mockReturnValueOnce(answer(200, lobby()))
    .mockReturnValueOnce(answer(201, ticket));
  vi.stubGlobal('fetch', fetch);
  const onJoined = show();
  expect(await screen.findByText('Expédition ABC347, avec Ada.')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText("Ton nom d'explorateur"), 'Bob');
  await userEvent.click(screen.getByRole('button', { name: "Rejoindre l'expédition" }));
  expect(onJoined).toHaveBeenCalledWith(ticket);
});

test('an unknown code says so and offers no form', async () => {
  vi.stubGlobal('fetch', () => answer(404, 'unknownSession'));
  show();
  expect(await screen.findByRole('alert')).toHaveTextContent('Aucune expédition');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('a server that is down is told apart from a wrong code', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('<html>', { status: 502 })));
  show();
  expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas');
});
