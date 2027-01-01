import type { JoinError } from '../protocol/JoinError';
import type { Lobby } from '../protocol/Lobby';
import type { Ticket } from '../protocol/Ticket';

/** Why a request failed: the server's own reason, or `network` when it never answered. */
export type SessionFailure = JoinError | 'network';

export class SessionError extends Error {
  readonly reason: SessionFailure;

  constructor(reason: SessionFailure) {
    super(reason);
    this.reason = reason;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/sessions${path}`, init);
  } catch {
    throw new SessionError('network');
  }
  // A proxy in front of a stopped server answers with an HTML page rather than JSON.
  const body: unknown = await response.json().catch(() => 'network');
  if (!response.ok)
    throw new SessionError(typeof body === 'string' ? (body as JoinError) : 'network');
  return body as T;
}

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const openSession = (name: string) => request<Ticket>('', post({ name }));

export const joinSession = (code: string, name: string) =>
  request<Ticket>(`/${encodeURIComponent(code)}/players`, post({ name }));

export const lookUpSession = (code: string) => request<Lobby>(`/${encodeURIComponent(code)}`);
