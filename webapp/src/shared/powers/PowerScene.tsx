import type { Role } from '../../protocol/Role';
import { Stage } from '../stage/Stage';
import { SCENES } from './scenes';

interface PowerSceneProps {
  role: Role;
  power: 'first' | 'second';
}

/** A power played on a few rooms of the board, over and over. The words beside it say the same. */
export function PowerScene({ role, power }: PowerSceneProps) {
  return <Stage scene={SCENES[role][power]} name={power} />;
}
