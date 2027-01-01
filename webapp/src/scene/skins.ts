import type { Role } from '../protocol/Role';
import bodyguard from './models/explorers-bodyguard.webp?url';
import climber from './models/explorers-climber.webp?url';
import diver from './models/explorers-diver.webp?url';
import engineer from './models/explorers-engineer.webp?url';
import geologist from './models/explorers-geologist.webp?url';
import leader from './models/explorers-leader.webp?url';
import medic from './models/explorers-medic.webp?url';
import scout from './models/explorers-scout.webp?url';

/** What each explorer wears: a picture of its own, as the policy of the site wants no picture in a model. */
export const SKINS: Record<Role, string> = {
  diver,
  scout,
  geologist,
  engineer,
  climber,
  medic,
  bodyguard,
  leader,
};
