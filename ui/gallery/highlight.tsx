/**
 * The HIGHLIGHT page of the gallery (`/highlight`): the highlighted part of a
 * bar chart and of a histogram in its three states, side by side, in both
 * themes. The figures are `highlightStates.tsx`; this file only mounts them.
 *
 * Its own page for the reason the Sheet and the Frame are: eighteen more charts
 * in the cockpit's document would change every chart count its smoke asserts.
 */
import { createRoot } from 'react-dom/client';
import { HighlightStates } from './highlightStates.js';

const el = document.getElementById('root');
if (!el) throw new Error('highlight page: #root missing');
createRoot(el).render(<HighlightStates />);
