import { useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import {
  type AnimationClip,
  type Mesh,
  type MeshStandardMaterial,
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  type SkinnedMesh,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { prefersReducedMotion } from '../game/store';
import { Performer } from './Performer';

/** No decoder: our models do without, and the site's security policy refuses WebAssembly. */
export const useModel = (url: string) => useGLTF(url, false, false);
const asked = new Set<string>();
export const preloadModel = (url: string) => {
  asked.add(url);
  useGLTF.preload(url, false, false);
};
/** The picture that a model wears. */
const pictures = new Set<string>();
function useSkin(url: string) {
  pictures.add(url);
  return useTexture(url, (texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = 4;
  });
}

/** A picture that holds numbers rather than colours, and repeats. */
export function useGrain(url: string) {
  pictures.add(url);
  return useTexture(url, (texture) => {
    texture.colorSpace = NoColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 4;
  });
}

/** What failed to load would otherwise stay so until the page is opened again. */
export const forgetModels = () => {
  asked.forEach((url) => useGLTF.clear(url));
  pictures.forEach((url) => useTexture.clear(url));
};

/** The surfaces that shine, by the names they have in Blender. */
const LIT = new Set(['glow', 'ember']);

const isSkinned = (object: Object3D): object is SkinnedMesh => 'isSkinnedMesh' in object;
export const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object;

/** A copy of a model that moves on its own. `only` names what to keep of a file with several. */
function cast(scene: Object3D, only?: string, skin?: Texture) {
  const model = clone(scene);
  const meshes: Mesh[] = [];
  for (const figure of model.children[0].children.filter((child) => !('isBone' in child))) {
    if (only && figure.name !== only) figure.removeFromParent();
    else figure.traverse((part) => isMesh(part) && meshes.push(part));
  }
  const own: MeshStandardMaterial[] = [];
  const skeleton = meshes.find(isSkinned)?.skeleton;
  for (const mesh of meshes) {
    mesh.castShadow = true;
    // Its bounds are those of the pose it was built in: it would vanish while it lies down.
    mesh.frustumCulled = false;
    if (isSkinned(mesh) && skeleton) mesh.skeleton = skeleton;
    const material = mesh.material as MeshStandardMaterial;
    if (!skin && !LIT.has(material.name)) continue;
    // Each puts its own light out.
    const mine = material.clone();
    if (skin) {
      mine.map = skin;
      mine.color.set('white');
      if (LIT.has(material.name)) {
        mine.emissiveMap = skin;
        mine.emissive.set('white');
      }
    }
    mesh.material = mine;
    own.push(mine);
  }
  return { model, own, glow: own.filter(({ name }) => LIT.has(name)) };
}

/** One model of the scene, and who plays its animations. */
export function useActor(url: string) {
  const { scene, animations } = useModel(url);
  return usePerformance(
    useMemo(() => cast(scene), [scene]),
    animations,
  );
}

/** One figure of a file with several, in the picture that it wears. */
export function useDressedActor(url: string, only: string, wears: string) {
  const { scene, animations } = useModel(url);
  const skin = useSkin(wears);
  return usePerformance(
    useMemo(() => cast(scene, only, skin), [scene, only, skin]),
    animations,
  );
}

function usePerformance(
  { model, own, glow }: ReturnType<typeof cast>,
  animations: AnimationClip[],
) {
  const performer = useMemo(
    () => new Performer(model, animations, prefersReducedMotion()),
    [model, animations],
  );
  useEffect(() => () => performer.dispose(), [performer]);
  useEffect(() => () => own.forEach((material) => material.dispose()), [own]);
  return { model, glow, performer };
}
