import type { Role } from '../protocol/Role';

/** Shared by the badges and the figures. Apart from the scene, which drags the 3D engine in. */
export const ROLE_COLOR: Record<Role, string> = {
  guide: '#ffb347',
  geologist: '#6db6ff',
  diver: '#43d6c2',
  engineer: '#e0835a',
  rescuer: '#a5d75b',
  biologist: '#dc86dc',
};
