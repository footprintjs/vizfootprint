/** Scrolling goes along the floor. */
import { play } from '../scrolled.ts';
import { LAST, isDay, skyAt } from './script.ts';

export const walk = (root: HTMLElement) => play(root, { last: LAST, open: async () => (await import('./scene.ts')).Floor, sky: (p) => skyAt(p), dark: () => (isDay() ? 0 : 1) });
