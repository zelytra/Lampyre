import type { Role } from '../protocol/Role';

/** Shared by the badges and the figures. Apart from the scene, which drags the 3D engine in. */
export const ROLE_COLOR: Record<Role, string> = {
  diver: '#43d6c2',
  scout: '#ff7aa5',
  geologist: '#6db6ff',
  engineer: '#e8794a',
  climber: '#ffb938',
  medic: '#a5d75b',
  bodyguard: '#b194ff',
  leader: '#e4eef5',
};
