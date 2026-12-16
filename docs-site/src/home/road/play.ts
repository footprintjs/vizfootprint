/** Scrolling is the walk. */
import { play } from '../scrolled.ts';
import { LAST, colourAt, darkAt } from './script.ts';

export const walk = (root: HTMLElement) => play(root, { last: LAST, open: async () => (await import('./scene.ts')).Road, sky: (p) => colourAt(p, 'sky'), dark: darkAt });
