import type { Role } from '../protocol/Role';

/** Photographs of the models, made by `blender/build.sh pictures`. */
const files = import.meta.glob<string>('./*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const portraitOf = (role: Role): string => files[`./${role}.webp`];
