/** Patch colours, ordered so neighbouring indices contrast. Largest piece gets the first. */
export const PATCHES = [
  '#E4572E', // tomato
  '#2A9D8F', // teal
  '#F2A93B', // marigold
  '#3D5A98', // cobalt
  '#B5577E', // berry
  '#7FA650', // moss
  '#F28F7A', // coral
  '#5FA8D3', // sky
  '#8E5A3C', // walnut
  '#A48BC4', // lilac
  '#2F6B5A', // pine
  '#E0B867', // straw
  '#C2413B', // brick
  '#4E8A9A', // slate teal
];

export const patchColor = (i: number) => PATCHES[i % PATCHES.length];

/** What players would call the first eight colours, in the same order (used by the coach). */
export const PATCH_NAMES = ['red', 'teal', 'gold', 'dark blue', 'pink', 'green', 'coral', 'light blue'];
