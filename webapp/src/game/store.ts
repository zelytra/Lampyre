import { create } from 'zustand';
import { connect, type Connection, type LinkState } from '../net/connection';
import { forgetTicket } from '../net/tickets';
import type { Action } from '../protocol/Action';
import type { ClientMessage } from '../protocol/ClientMessage';
import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import type { Hold } from '../protocol/Hold';
import type { Lobby } from '../protocol/Lobby';
import type { Refusal } from '../protocol/Refusal';
import type { ServerMessage } from '../protocol/ServerMessage';
import type { Ticket } from '../protocol/Ticket';
import { applyEvent, durationOf } from './playback';

/** An event on stage, numbered so that two identical ones in a row are still two. */
export interface Cue {
  id: number;
  event: Event;
}

interface Update {
  events: Event[];
  view: GameView;
  /** Where the room it draws was held since. */
  held?: Hold;
}

const JOURNAL_LENGTH = 40;
/** Updates waiting behind the one on stage before the playback stops lingering on each. */
const HURRY_FROM = 2;
/** An opening that cannot be shown gives way after this long: the models may never arrive. */
const OPENING_LIMIT = 15_000;

export interface GameState {
  link: LinkState;
  /** The seat was removed, or the server no longer knows it. */
  gone: boolean;
  seat: number | null;
  lobby: Lobby | null;
  /** The board as drawn: behind the server's while events are being played. */
  shown: GameView | null;
  cue: Cue | null;
  journal: Cue[];
  /** Where the room in hand is held, by whoever drew it. */
  held: Hold | null;
  /** True while events are played: nothing can be clicked until the board has caught up. */
  busy: boolean;
  /** A game has just started, and how it came to that is on stage: the first round waits. */
  opening: boolean;
  refusal: { id: number; reason: Refusal } | null;

  join: (ticket: Ticket) => () => void;
  receive: (message: ServerMessage) => void;
  send: (message: ClientMessage) => void;
  act: (action: Action) => void;
  /** The opening has been seen, or skipped. */
  endOpening: () => void;
}

let connection: Connection | null = null;
let waiting: Update[] = [];
/** Changes whenever what is on stage is thrown away, so that a playback in progress stops. */
let stage = 0;
let nextId = 0;
let seen: (() => void) | null = null;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const useGame = create<GameState>()((set, get) => {
  const clearStage = () => {
    stage += 1;
    waiting = [];
    set({ opening: false });
  };

  const play = async () => {
    const mine = stage;
    set({ busy: true });
    if (get().opening) {
      await Promise.race([new Promise<void>((done) => (seen = done)), pause(OPENING_LIMIT)]);
      if (mine !== stage) return;
      set({ opening: false });
    }
    for (let update = waiting.shift(); update; update = waiting.shift()) {
      for (const event of update.events) {
        const cue = { id: (nextId += 1), event };
        const lasts = durationOf(event, get().shown);
        set(({ shown, journal }) => ({
          shown: shown && applyEvent(shown, event),
          cue,
          journal: [...journal, cue].slice(-JOURNAL_LENGTH),
        }));
        const pace = waiting.length >= HURRY_FROM || prefersReducedMotion() ? 0.25 : 1;
        await pause(lasts * pace);
        if (mine !== stage) return;
      }
      // The server's word is final, whatever the playback made of the events.
      const { view, held } = update;
      set((state) => ({
        shown: view,
        cue: null,
        held: view.pending && (held ?? state.held),
      }));
    }
    set({ busy: false });
  };

  return {
    link: 'connecting',
    gone: false,
    seat: null,
    lobby: null,
    shown: null,
    cue: null,
    journal: [],
    held: null,
    busy: false,
    opening: false,
    refusal: null,

    join: (ticket) => {
      clearStage();
      set({
        link: 'connecting',
        gone: false,
        seat: null,
        lobby: null,
        shown: null,
        cue: null,
        journal: [],
        held: null,
        busy: false,
        refusal: null,
      });
      const mine = connect(ticket, {
        onMessage: (message) => {
          if (message.type === 'gone') forgetTicket(ticket.code);
          get().receive(message);
        },
        onState: (link) => set({ link }),
      });
      connection = mine;
      return () => {
        mine.close();
        if (connection === mine) connection = null;
        clearStage();
      };
    },

    receive: (message) => {
      switch (message.type) {
        case 'welcome':
          // A snapshot: whatever was on stage is already part of it.
          clearStage();
          set({
            seat: message.seat,
            lobby: message.lobby,
            shown: message.game,
            cue: null,
            held: null,
            busy: false,
          });
          return;
        case 'lobby':
          set({ lobby: message.lobby });
          if (message.lobby.phase === 'gathering') {
            clearStage();
            set({ shown: null, cue: null, journal: [], held: null, busy: false });
          }
          return;
        case 'update':
          // No board yet, and it does not come with a seat: the game starts under our eyes.
          if (!get().shown) set({ shown: message.view, opening: !prefersReducedMotion() });
          waiting.push({ events: message.events, view: message.view });
          if (!get().busy) void play();
          return;
        case 'held': {
          // It is about the last draw received, which may still be waiting to be played.
          const last = waiting.at(-1);
          if (last) last.held = message.hold;
          else set({ held: message.hold });
          return;
        }
        case 'refused':
          set({ refusal: { id: (nextId += 1), reason: message.reason } });
          return;
        case 'gone':
          clearStage();
          set({ gone: true });
      }
    },

    send: (message) => connection?.send(message),
    act: (action) => connection?.send({ type: 'act', action }),
    endOpening: () => seen?.(),
  };
});
