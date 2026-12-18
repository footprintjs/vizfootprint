import type { LinkView } from '../../src/links/index.js';

export const views: LinkView[] = [
  { viewId: 'map', voice: ['point', 'match'] },
  { viewId: 'weeks', voice: ['interval'] },
  { viewId: 'diseases', voice: ['point'] },
  { viewId: 'trend', voice: ['encoding'] },
  { viewId: 'silent', voice: ['point'] },
];
export const does = {
  map: 'click a state on the map to select it, shift-click for several',
  weeks: 'brush a range of weeks to narrow the time window',
  diseases: 'pick a disease to focus the dashboard on it',
  trend: "follow one area's weekly trend",
};
