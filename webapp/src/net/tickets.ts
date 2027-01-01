import type { Ticket } from '../protocol/Ticket';

/**
 * The seats this browser holds, one per session. Kept in `localStorage` so that a reload, or a
 * phone that killed the tab, comes back to the same seat.
 */
const key = (code: string) => `lampyre:ticket:${code.toUpperCase()}`;
const NAME_KEY = 'lampyre:name';

export function saveTicket(ticket: Ticket) {
  localStorage.setItem(key(ticket.code), JSON.stringify(ticket));
}

export function findTicket(code: string): Ticket | null {
  const saved = localStorage.getItem(key(code));
  if (!saved) return null;
  try {
    return JSON.parse(saved) as Ticket;
  } catch {
    return null;
  }
}

export function forgetTicket(code: string) {
  localStorage.removeItem(key(code));
}

export const rememberedName = () => localStorage.getItem(NAME_KEY) ?? '';
export const rememberName = (name: string) => localStorage.setItem(NAME_KEY, name);
