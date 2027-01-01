import type { ClientMessage } from '../protocol/ClientMessage';
import type { ServerMessage } from '../protocol/ServerMessage';
import type { Ticket } from '../protocol/Ticket';

export type LinkState = 'connecting' | 'open' | 'lost';

interface Handlers {
  onMessage: (message: ServerMessage) => void;
  onState: (state: LinkState) => void;
}

export interface Connection {
  send: (message: ClientMessage) => void;
  close: () => void;
}

const FIRST_RETRY = 500;
const SLOWEST_RETRY = 8_000;

/** A connection that comes back by itself: the server welcomes the seat with a full snapshot. */
export function connect(ticket: Ticket, { onMessage, onState }: Handlers): Connection {
  let socket: WebSocket;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let delay = FIRST_RETRY;
  let closed = false;

  const open = () => {
    onState('connecting');
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${scheme}://${location.host}/api/sessions/${ticket.code}/socket`);
    socket.onopen = () => {
      const hello: ClientMessage = { type: 'hello', token: ticket.token };
      socket.send(JSON.stringify(hello));
    };
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(String(data)) as ServerMessage;
      if (message.type === 'gone') closed = true;
      if (message.type === 'welcome') {
        delay = FIRST_RETRY;
        onState('open');
      }
      onMessage(message);
    };
    socket.onclose = () => {
      if (closed) return;
      onState('lost');
      retry = setTimeout(open, delay);
      delay = Math.min(delay * 2, SLOWEST_RETRY);
    };
  };
  open();

  return {
    send: (message) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    close: () => {
      closed = true;
      clearTimeout(retry);
      socket.close();
    },
  };
}
