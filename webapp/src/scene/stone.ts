import { Color, MeshStandardMaterial, type Texture } from 'three';
import { GLOW } from './palette';

/** Shared by everything that lives in the cave. It stands still under reduced motion. */
export const breath = { value: 0 };
const grain: { value: Texture | null } = { value: null };

/** The grain of the rock: two slopes in red and green, its height in blue. */
export const layGrain = (texture: Texture) => {
  grain.value = texture;
};

const VERTEX_HEAD = /* glsl */ `
#include <common>
attribute vec2 live;
uniform float uTime;
varying vec2 vLive;
varying vec3 vPlace;
varying vec3 vFacing;
`;

const VERTEX_SWAY = /* glsl */ `
#include <begin_vertex>
#ifdef ALL_ROCK
vLive = vec2(1.0, 0.0);
#else
vLive = live;
#endif
vPlace = position;
vFacing = normal;
if (vLive.x < 0.9) {
  vec2 at = modelMatrix[3].xz + position.xz;
  vec2 air = vec2(sin(uTime * 1.1 + at.x * 2.0 + at.y), cos(uTime * 0.9 + at.y * 2.0));
  air += 0.4 * sin(uTime * 2.6 + at.yx * 3.0);
  transformed.xz += vLive.x * 0.06 * air;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
uniform float uTime;
uniform sampler2D uGrain;
uniform mat3 normalMatrix;
uniform vec3 uMould;
uniform vec3 uMouldToo;
uniform vec3 uPool;
varying vec2 vLive;
varying vec3 vPlace;
varying vec3 vFacing;
`;

/** The same picture from three sides, each as much as the rock faces it: no seam to hide. */
const FRAGMENT_COLOR = /* glsl */ `
#include <color_fragment>
float rock = step(0.9, vLive.x);
vec3 facing = normalize(vFacing);
vec3 side = pow(abs(facing), vec3(5.0));
side /= side.x + side.y + side.z;
vec3 grainX = texture2D(uGrain, vPlace.zy * 0.85).rgb;
vec3 grainY = texture2D(uGrain, vPlace.xz * 0.85).rgb;
vec3 grainZ = texture2D(uGrain, vPlace.xy * 0.85).rgb;
// The same once more, much larger: clouds to spread the mould by.
float veil = texture2D(uGrain, vPlace.xz * 0.23 + vPlace.y * vec2(0.19, 0.27)).b;
float hollow = 1.0 - (grainX.b * side.x + grainY.b * side.y + grainZ.b * side.z);
diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.92, 0.98, 1.04), vec3(0.3, 0.4, 0.5), smoothstep(0.3, 0.8, hollow)), rock);
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = mix(0.55, 0.45 + 0.6 * hollow, rock);
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec2 slopeX = grainX.rg * 2.0 - 1.0;
vec2 slopeY = grainY.rg * 2.0 - 1.0;
vec2 slopeZ = grainZ.rg * 2.0 - 1.0;
vec3 slope = vec3(0.0, slopeX.y, slopeX.x) * side.x;
slope += vec3(slopeY.x, 0.0, slopeY.y) * side.y;
slope += vec3(slopeZ.x, slopeZ.y, 0.0) * side.z;
normal = normalize(normal + normalMatrix * slope * rock);
`;

/** Mould settles in the hollows of the rock. All that glows breathes, each at its own time. */
const FRAGMENT_GLOW = /* glsl */ `
#include <emissivemap_fragment>
float wave = 0.84 + 0.16 * sin(uTime * 0.9 + vPlace.x * 2.3 + vPlace.z * 1.9 + vPlace.y * 2.0);
vec3 tint = mix(uMould, uMouldToo, smoothstep(0.3, 0.75, veil));
#ifdef ALL_ROCK
float mould = 0.0;
#else
float mould = rock * smoothstep(0.55, 1.25, vColor.a + 1.7 * (0.5 - veil));
mould *= 0.05 + smoothstep(0.35, 0.75, hollow);
#endif
totalEmissiveRadiance += (vColor.rgb * vLive.y * mix(2.0, 1.1, rock) + tint * mould * 0.38) * wave;
// The ground holds a light of its own, which dies out towards the rim of the room.
float ground = rock * smoothstep(0.5, 0.95, facing.y) * smoothstep(0.08, 0.0, vPlace.y);
ground *= smoothstep(1.12, 0.05, length(vPlace.xz));
totalEmissiveRadiance += diffuseColor.rgb * uPool * ground * 1.25;
`;

/** The matter of the whole cave: rock, mould, and what grows on them. `bare` ones are all rock. */
function makeStone({ glow = 0, bare = false } = {}) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    emissive: GLOW.explore,
    emissiveIntensity: glow,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: breath,
      uGrain: grain,
      uMould: { value: new Color(GLOW.mould) },
      uMouldToo: { value: new Color(GLOW.deep) },
      uPool: { value: new Color(GLOW.pool) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_SWAY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <emissivemap_fragment>', FRAGMENT_GLOW);
  };
  material.customProgramCacheKey = () => 'stone';
  if (bare) material.defines = { ...material.defines, ALL_ROCK: '' };
  return material;
}

export const STONE = makeStone();
/** A room still in the hand of the player. */
export const HELD = makeStone({ glow: 0.07 });
/** Stones that have just broken off. */
export const BROKEN = makeStone({ bare: true });

const WATER_HEAD = /* glsl */ `
#include <common>
uniform float uTime;
uniform float uReach;
varying vec3 vPlace;
`;

/** Ripples are only in the light: the surface itself is flat. */
const WATER_COLOR = /* glsl */ `
#include <color_fragment>
float out_ = length(vPlace.xz);
if (out_ > uReach) discard;
vec2 p = vPlace.xz * 5.0;
vec2 bend = vec2(sin(p.y * 1.3 + uTime * 0.7), cos(p.x * 1.1 - uTime * 0.6));
float lines = sin(p.x + bend.x * 1.6 + uTime * 0.4) * sin(p.y + bend.y * 1.6 - uTime * 0.3);
float light = smoothstep(0.16, 0.0, abs(lines));
`;

const WATER_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec2 ripple = 0.1 * vec2(cos(p.x * 1.9 + bend.y * 2.0 + uTime), sin(p.y * 2.1 + bend.x * 2.0 - uTime));
normal = normalize(normalMatrix * vec3(ripple.x, 1.0, ripple.y));
`;

const WATER_GLOW = /* glsl */ `
#include <emissivemap_fragment>
float shore = smoothstep(0.1, 0.0, uReach - out_);
totalEmissiveRadiance += emissive * (light * 0.9 + shore * 0.8);
diffuseColor.a = min(1.0, diffuseColor.a + light * 0.15 + shore * 0.3);
`;

/** Water as far as `reach` from its middle. */
export function makeWater(reach: { value: number }) {
  const material = new MeshStandardMaterial({
    color: '#0a5a78',
    emissive: GLOW.water,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: breath, uReach: reach });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${WATER_HEAD}uniform mat3 normalMatrix;`)
      .replace('#include <color_fragment>', WATER_COLOR)
      .replace('#include <normal_fragment_maps>', WATER_NORMAL)
      .replace('#include <emissivemap_fragment>', WATER_GLOW);
  };
  material.customProgramCacheKey = () => 'water';
  return material;
}

/** Streaks that run down with the time, drawn out from the clouds of the grain. */
const STREAM_COLOR = /* glsl */ `
#include <color_fragment>
float slow = texture2D(uGrain, vec2(vPlace.x * 0.3 - uTime * 0.22, vPlace.z * 1.5)).b;
float fast = texture2D(uGrain, vec2(vPlace.x * 0.45 - uTime * 0.4, vPlace.z * 2.9 + 0.4)).b;
float light = smoothstep(0.5, 0.85, slow * 0.5 + fast * 0.6);
float bank = smoothstep(0.4, 0.26, abs(vPlace.z));
diffuseColor.a *= bank * (0.35 + light);
`;

const STREAM_GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += emissive * light * bank;
`;

/** The film of water on a slide, which goes down to the east. */
export const STREAM = (() => {
  const material = new MeshStandardMaterial({
    color: '#5fc2e4',
    emissive: GLOW.water,
    emissiveIntensity: 0.14,
    roughness: 0.12,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: breath, uGrain: grain });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTime;\nuniform sampler2D uGrain;\nvarying vec3 vPlace;',
      )
      .replace('#include <color_fragment>', STREAM_COLOR)
      .replace('#include <emissivemap_fragment>', STREAM_GLOW);
  };
  material.customProgramCacheKey = () => 'stream';
  return material;
})();
