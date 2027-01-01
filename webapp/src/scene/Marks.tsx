import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { DoubleSide, type Group, type MeshBasicMaterial } from 'three';
import { cellKey, sameCell } from '../game/grid';
import type { Action } from '../protocol/Action';
import type { GameView } from '../protocol/GameView';
import type { Cell } from '../protocol/Cell';
import { CORNER, TABLE, toWorld } from './layout';
import { MARK } from './palette';

interface OutlineProps {
  at: Cell;
  color: string;
  width: number;
  y: number;
  opacity?: number;
}

/** A square lying on the ground, aligned with the rooms. */
function Outline({ at, color, width, y, opacity = 0.9 }: OutlineProps) {
  const [x, , z] = toWorld(at);
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[CORNER * (0.94 - width), CORNER * 0.94, 4, 1, Math.PI / 4]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        side={DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

interface TargetProps {
  at: Cell;
  color: string;
  /** Stands out without being pointed at. */
  lit?: boolean;
  /** An empty place: its frame lies on the table, not on a tile. */
  empty?: boolean;
  onPick: () => void;
}

function Target({ at, color, lit = false, empty = false, onPick }: TargetProps) {
  const [hovered, setHovered] = useState(false);
  const fill = useRef<MeshBasicMaterial>(null);
  const [x, , z] = toWorld(at);
  const y = empty ? TABLE + 0.012 : 0.03;
  useFrame(({ clock }) => {
    if (!fill.current) return;
    fill.current.opacity = hovered || lit ? 0.42 : 0.14 + Math.sin(clock.elapsedTime * 3) * 0.05;
  });
  const hover = (inside: boolean) => {
    setHovered(inside);
    document.body.style.cursor = inside ? 'pointer' : '';
  };
  return (
    <>
      <mesh
        position={[x, y, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(event) => {
          event.stopPropagation();
          hover(false);
          onPick();
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          hover(true);
        }}
        onPointerOut={() => hover(false)}
      >
        <circleGeometry args={[CORNER * 0.9, 4, Math.PI / 4]} />
        <meshBasicMaterial
          ref={fill}
          color={color}
          transparent
          depthWrite={false}
          side={DoubleSide}
        />
      </mesh>
      <Outline at={at} color={color} width={0.07} y={y + 0.004} />
    </>
  );
}

/** Where an action happens on the board, for those that happen somewhere else than here. */
function placeOf(action: Action, view: GameView): Cell | null {
  switch (action.type) {
    case 'move':
    case 'swim':
    case 'squeeze':
    case 'run':
    case 'sprint':
      return action.to;
    case 'clear':
    case 'surface':
      return action.at;
    case 'repel':
      return view.prowlers.find(({ id }) => id === action.prowler)?.pos ?? null;
    default:
      return null;
  }
}

const COLORS: Partial<Record<Action['type'], string>> = {
  run: MARK.run,
  sprint: MARK.run,
  repel: MARK.repel,
};

function Pointer({ at }: { at: Cell }) {
  const arrow = useRef<Group>(null);
  const [x, , z] = toWorld(at);
  useFrame(({ clock }) => {
    if (arrow.current) arrow.current.position.y = 1.35 + Math.sin(clock.elapsedTime * 3.5) * 0.12;
  });
  return (
    <group ref={arrow} position={[x, 1.35, z]}>
      <mesh rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.16, 0.34, 4]} />
        <meshBasicMaterial color={MARK.reach} />
      </mesh>
    </group>
  );
}

interface MarksProps {
  view: GameView;
  /** False while it is somebody else's turn, or while the board is moving. */
  playable: boolean;
  /** The place a room in hand is held over, and those it can go to. */
  choice: { at: Cell | null; spots: Cell[]; moveTo: (at: Cell) => void };
  /** The unknown room the player is being asked about. */
  asked: Cell | null;
  onAct: (action: Action) => void;
  onAsk: (at: Cell) => void;
}

/** What can be done, what is advised and what is threatened, drawn on the board itself. */
export function Marks({ view, playable, choice, asked, onAct, onAsk }: MarksProps) {
  if (view.pending) {
    const others = choice.spots.filter((at) => !choice.at || !sameCell(at, choice.at));
    if (!playable) return null;
    return others.map((at) => (
      <Target
        key={cellKey(at)}
        at={at}
        color={MARK.explore}
        empty
        onPick={() => choice.moveTo(at)}
      />
    ));
  }
  // Nobody walks into a prowler by a slip of the finger: that one is only among the buttons.
  const targets = view.options.flatMap(({ action, blocked, risk }) => {
    const at = placeOf(action, view);
    return at && !blocked && risk !== 'prowlerAhead' ? [{ action, at }] : [];
  });
  const draws = view.options.some(
    ({ action, blocked }) => (action.type === 'explore' || action.type === 'reveal') && !blocked,
  );
  const unknown = draws ? view.exits : [];
  const advised = view.advice && placeOf(view.advice.action, view);
  return (
    <>
      {view.threats.map(({ at, echo, certain }) => (
        <Outline
          key={`${cellKey(at)}${echo}`}
          at={at}
          color={MARK.danger}
          opacity={certain ? 1 : 0.55}
          width={0.035}
          y={0.022}
        />
      ))}
      {playable &&
        targets.map(({ action, at }) => (
          <Target
            key={`${action.type}${cellKey(at)}`}
            at={at}
            color={COLORS[action.type] ?? MARK.reach}
            onPick={() => onAct(action)}
          />
        ))}
      {playable &&
        unknown.map((at) => (
          <Target
            key={`unknown${cellKey(at)}`}
            at={at}
            color={MARK.explore}
            lit={asked !== null && sameCell(at, asked)}
            empty
            onPick={() => onAsk(at)}
          />
        ))}
      {playable && advised && <Pointer at={advised} />}
    </>
  );
}
