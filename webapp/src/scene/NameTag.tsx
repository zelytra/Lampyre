import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { INK } from './palette';

const HEIGHT = 64;
const FONT = '700 40px "Alegreya Sans", sans-serif';
const EDGE = 4;

/** A name written on a slip of paper that always faces the camera. */
function drawName(name: string, color: string) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  context.font = FONT;
  const width = Math.ceil(context.measureText(name).width) + 36;
  canvas.width = width;
  canvas.height = HEIGHT;
  context.fillStyle = INK.slip;
  context.strokeStyle = color;
  context.lineWidth = EDGE;
  context.beginPath();
  context.roundRect(EDGE / 2, EDGE / 2, width - EDGE, HEIGHT - EDGE, 12);
  context.fill();
  context.stroke();
  // Resizing a canvas resets everything that was set on it.
  context.font = FONT;
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(name, width / 2, HEIGHT / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, ratio: width / HEIGHT };
}

const SIZE = 0.26;

interface NameTagProps {
  name: string;
  color: string;
  /** How far above the foot of the pawn. */
  high: number;
}

export function NameTag({ name, color, high }: NameTagProps) {
  const { texture, ratio } = useMemo(() => drawName(name, color), [name, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[0, high, 0]} scale={[SIZE * ratio, SIZE, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}
