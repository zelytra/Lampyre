import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

const HEIGHT = 64;
const FONT = '700 40px "Alegreya Sans", sans-serif';

/** A name drawn on a small plate that always faces the camera. */
function drawName(name: string, color: string) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  context.font = FONT;
  const width = Math.ceil(context.measureText(name).width) + 36;
  canvas.width = width;
  canvas.height = HEIGHT;
  context.fillStyle = 'rgb(8 13 16 / 78%)';
  context.beginPath();
  context.roundRect(0, 0, width, HEIGHT, HEIGHT / 2);
  context.fill();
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

export function NameTag({ name, color }: { name: string; color: string }) {
  const { texture, ratio } = useMemo(() => drawName(name, color), [name, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[0, 1.02, 0]} scale={[SIZE * ratio, SIZE, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}
