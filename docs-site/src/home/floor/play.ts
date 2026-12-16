/** Scrolling goes along the floor. */
import { play } from '../scrolled.ts';
import { LAST, SKY } from './script.ts';

export const walk = (root: HTMLElement) => play(root, { last: LAST, open: async () => (await import('./scene.ts')).Floor, sky: () => SKY, dark: () => 1 });
