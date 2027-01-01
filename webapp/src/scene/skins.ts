import type { Role } from '../protocol/Role';
import biologist from './models/explorers-biologist.webp?url';
import diver from './models/explorers-diver.webp?url';
import engineer from './models/explorers-engineer.webp?url';
import geologist from './models/explorers-geologist.webp?url';
import guide from './models/explorers-guide.webp?url';
import rescuer from './models/explorers-rescuer.webp?url';

/** What each explorer wears: a picture of its own, as the policy of the site wants no picture in a model. */
export const SKINS: Record<Role, string> = {
  guide,
  geologist,
  diver,
  engineer,
  rescuer,
  biologist,
};
