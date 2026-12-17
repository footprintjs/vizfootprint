import type { EndNames } from '../../../data/rangeEnd.js';

/** How the session's door names a range's ends in a refusal: `the low end of the range`, as its end rule always has. */
export const RANGE_END_NAMES: EndNames = (at) => `${at === 0 ? 'the low end' : 'the high end'} of the range`;
