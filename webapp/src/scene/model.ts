import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh } from 'three';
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
/** A model that failed to load would otherwise stay so until the page is opened again. */
export const forgetModels = () => asked.forEach((url) => useGLTF.clear(url));

/** The surfaces that shine, by the names they have in Blender. */
const LIT = new Set(['glow', 'ember']);

const isSkinned = (object: Object3D): object is SkinnedMesh => 'isSkinnedMesh' in object;
const isMesh = (object: Object3D): object is Mesh => 'isMesh' in object;

/** A copy of a model that moves on its own. `only` names what to keep of a file with several. */
function cast(scene: Object3D, only?: string) {
  const model = clone(scene);
  const meshes: Mesh[] = [];
  for (const figure of model.children[0].children.filter((child) => !('isBone' in child))) {
    if (only && figure.name !== only) figure.removeFromParent();
    else figure.traverse((part) => isMesh(part) && meshes.push(part));
  }
  const glow: MeshStandardMaterial[] = [];
  const skeleton = meshes.find(isSkinned)?.skeleton;
  for (const mesh of meshes) {
    mesh.castShadow = true;
    // Its bounds are those of the pose it was built in: it would vanish while it lies down.
    mesh.frustumCulled = false;
    if (isSkinned(mesh) && skeleton) mesh.skeleton = skeleton;
    const material = mesh.material as MeshStandardMaterial;
    if (!LIT.has(material.name)) continue;
    // Each puts its own light out.
    mesh.material = material.clone();
    glow.push(mesh.material as MeshStandardMaterial);
  }
  return { model, glow };
}

/** One model of the scene, and who plays its animations. */
export function useActor(url: string, only?: string) {
  const { scene, animations } = useModel(url);
  const { model, glow } = useMemo(() => cast(scene, only), [scene, only]);
  const performer = useMemo(
    () => new Performer(model, animations, prefersReducedMotion()),
    [model, animations],
  );
  useEffect(() => () => performer.dispose(), [performer]);
  useEffect(() => () => glow.forEach((material) => material.dispose()), [glow]);
  return { model, glow, performer };
}
