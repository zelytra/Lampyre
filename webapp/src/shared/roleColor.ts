import type { Role } from '../protocol/Role';

/** Shared by the badges and the figures. Apart from the scene, which drags the 3D engine in. */
export const ROLE_COLOR: Record<Role, string> = {
  lamplighter: '#ffb347',
  surveyor: '#6db6ff',
  dowser: '#43d6c2',
  timberer: '#e0835a',
  herbalist: '#a5d75b',
  whistler: '#dc86dc',
};
