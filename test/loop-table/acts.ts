/**
 * HOW EACH ROW IS PERFORMED: the person's gesture and the agent's tool call, one entry per row
 * of `table.ts` and under the same id.
 *
 * The person acts through the real thing nearest the hand: a mounted chart where the gesture is
 * a pointer on a chart, the screen store where a panel calls it, and the session door where the
 * store has none. The agent acts through `vizAsTools(...).call`.
 */
import { APPROVAL_ACTS } from './actsOnApprovals.js';
import { CHART_ACTS } from './actsOnCharts.js';
import { HISTORY_ACTS } from './actsOnHistory.js';
import { LINK_ACTS } from './actsOnLinks.js';
import { PHRASE_ACTS } from './actsOnPhrases.js';
import { WORD_ACTS } from './actsOnWords.js';
import type { Performance } from './measure.js';

export const ACTS: Readonly<Record<string, Performance>> = { ...CHART_ACTS, ...WORD_ACTS, ...PHRASE_ACTS, ...LINK_ACTS, ...HISTORY_ACTS, ...APPROVAL_ACTS };
