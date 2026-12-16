/** Scrolling goes along the floor. */
import { play } from '../scrolled.ts';
import { LAST, skyAt } from './script.ts';

export const walk = (root: HTMLElement) => play(root, { last: LAST, open: async () => (await import('./scene.ts')).Floor, sky: skyAt, dark: () => 1 });
