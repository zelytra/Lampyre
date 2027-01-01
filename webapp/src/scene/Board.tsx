import { CameraControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import type { Fog, Group } from 'three';
import type { RoomChoice } from '../features/play/useRoomChoice';
import { placeOfEvent } from '../game/places';
import { activeExplorer } from '../game/selectors';
import { type Cue, prefersReducedMotion } from '../game/store';
import type { Action } from '../protocol/Action';
import type { Cell } from '../protocol/Cell';
import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import { Effects } from './Effects';
import { Explorers } from './Explorers';
import { Inspector } from './Inspector';
import { toWorld } from './layout';
import { Marks } from './Marks';
import { GLOOM } from './palette';
import { Prowlers } from './Prowlers';
import { Links, PendingRoom, Rooms } from './Rooms';
import { Cloth, Lamp } from './Table';

const CAMERA_OFFSET = [0, 8.6, 6.4] as const;
/** Below this width for one unit of height, the camera steps back to keep the sides in view. */
const COMFORTABLE_ASPECT = 1.15;
/** Over the table while it is being set. */
const SETTING = [0, 12.5, 0.6] as const;

interface CameraProps {
  focus: Cell;
  recenter: number;
  setting: boolean;
}

/** Follows the action without ever taking the angle or the zoom away from the player. */
function Camera({ focus, recenter, setting }: CameraProps) {
  const controls = useRef<CameraControls>(null);
  const aspect = useThree(({ size }) => size.width / size.height);
  const stepBack = Math.min(Math.max(1, COMFORTABLE_ASPECT / aspect), 1.9);
  const { x: column, y: row } = focus;
  useEffect(() => {
    const [x, , z] = toWorld({ x: column, y: row });
    void controls.current?.moveTo(x, 0, z, true);
  }, [column, row]);
  const before = useRef(setting);
  useEffect(() => {
    const [x, , z] = toWorld({ x: column, y: row });
    const from = setting ? SETTING : CAMERA_OFFSET;
    const [dx, dy, dz] = from.map((offset) => offset * stepBack);
    const smooth = recenter > 0 || before.current !== setting;
    before.current = setting;
    void controls.current?.setLookAt(x + dx, dy, z + dz, x, 0, z, smooth);
    // On request or when the frame changes shape: the effect above handles the moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenter, stepBack, setting]);
  return (
    <CameraControls
      ref={controls}
      minDistance={4}
      maxDistance={38}
      minPolarAngle={0.02}
      maxPolarAngle={1.2}
      smoothTime={0.35}
    />
  );
}

/** The far end of the table is out of the light, but the whole board shows from high up. */
function Gloom() {
  const fog = useRef<Fog>(null);
  useFrame(({ camera }) => {
    if (!fog.current) return;
    fog.current.near = 12 + camera.position.y;
    fog.current.far = 34 + camera.position.y * 1.6;
  });
  return <fog ref={fog} attach="fog" args={[GLOOM, 20, 48]} />;
}

/** Somebody knocks on the table each time `trigger` changes to something. */
function Quake({ trigger, children }: { trigger: number | null; children: ReactNode }) {
  const group = useRef<Group>(null);
  const strength = useRef(0);
  useEffect(() => {
    if (trigger !== null && !prefersReducedMotion()) strength.current = 1;
  }, [trigger]);
  useFrame(({ clock }, delta) => {
    strength.current = Math.max(strength.current - delta * 1.3, 0);
    const swing = strength.current ** 2 * 0.13;
    const time = clock.elapsedTime * 45;
    group.current?.position.set(Math.sin(time) * swing, 0, Math.cos(time * 1.3) * swing);
  });
  return <group ref={group}>{children}</group>;
}

const shakes = (event: Event) =>
  ['rumbled', 'collapsed', 'blasted'].includes(event.type) ||
  (event.type === 'echoDrawn' && event.card.echo === 'tremor');

export interface BoardProps {
  view: GameView;
  cue: Cue | null;
  playable: boolean;
  choice: RoomChoice;
  asked: Cell | null;
  recenter: number;
  onAct: (action: Action) => void;
  onAsk: (at: Cell) => void;
  onTurnRoom?: () => void;
  /** The room being told about, and what is written about it. */
  inspected: Cell | null;
  note: RefObject<HTMLElement | null>;
  onInspect: (at: Cell | null) => void;
  /** The game is about to begin: the pieces are being put on the table. */
  setting: boolean;
  /** The board is there to be seen: its first pictures take a while. */
  onShown: () => void;
}

function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 4) onReady();
  });
  return null;
}

export function Board(props: BoardProps) {
  const { view, cue, playable, choice, asked, recenter, onAct, onAsk, onTurnRoom } = props;
  const { inspected, note, onInspect, setting, onShown } = props;
  const focus = (cue && placeOfEvent(cue.event, view)) ??
    activeExplorer(view)?.pos ?? { x: 0, y: 0 };
  return (
    // No tone mapping: a print has the colours it was printed with.
    <Canvas
      flat
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 42, position: [...CAMERA_OFFSET] }}
    >
      <color attach="background" args={[GLOOM]} />
      <Gloom />
      <Camera focus={focus} recenter={recenter} setting={setting} />
      <Lamp focus={focus} dark={view.card?.echo === 'dark'} />
      <Cloth />
      <Quake trigger={cue && shakes(cue.event) ? cue.id : null}>
        <Rooms tiles={view.tiles} spores={view.spores} />
        <Links tiles={view.tiles} />
        {view.pending && choice.at && (
          <PendingRoom
            pending={view.pending}
            offer={choice.offer}
            at={choice.at}
            turns={choice.turns}
            onTurn={onTurnRoom}
          />
        )}
        <Explorers view={view} cue={cue} setting={setting} />
        <Prowlers view={view} cue={cue} />
        <Marks
          view={view}
          playable={playable}
          choice={choice}
          asked={asked}
          onAct={onAct}
          onAsk={onAsk}
        />
        <Effects cue={cue} view={view} />
      </Quake>
      {setting ? (
        <Ready onReady={onShown} />
      ) : (
        <Inspector tiles={view.tiles} at={inspected} note={note} onInspect={onInspect} />
      )}
    </Canvas>
  );
}
