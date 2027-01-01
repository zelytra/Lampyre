import type { Role } from '../protocol/Role';

/**
 * The paint of each pawn, shared by the badges, the cards and the board: it is all that tells one
 * pawn from another. Apart from the scene, which drags the 3D engine in.
 */
export const ROLE_COLOR: Record<Role, string> = {
  diver: '#12988d',
  scout: '#d6447c',
  geologist: '#2c69bd',
  engineer: '#d65a22',
  climber: '#e5ab17',
  medic: '#5f9a2b',
  bodyguard: '#7048b6',
  leader: '#f6f3e8',
};

/** What is drawn over that paint. */
export const ROLE_INK: Record<Role, string> = {
  diver: '#ffffff',
  scout: '#ffffff',
  geologist: '#ffffff',
  engineer: '#ffffff',
  climber: '#071722',
  medic: '#ffffff',
  bodyguard: '#ffffff',
  leader: '#071722',
};
