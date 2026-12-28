import type { Actor } from '../../../cause/index.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import { stepsSinceAncestor } from '../../branchPath.js';
import type { IsReplaced } from '../../shownAnalysis.js';
import { showDeclarationsOf } from '../analysis/shown.js';
import type { LiveSession } from '../state.js';

/**
 * Holds what an adopt of this path would bring over. Where the path ends says which steps. An agent does not carry every
 * analysis step: the declarations in force say which (`../../names/rule.ts`). So for a path with such a step an agent's
 * adopt is held against them too. Any of them counts, as one under another name can hold the column of a step.
 */
export function showPathOf(session: LiveSession, name: string, actor: Actor): IsReplaced {
  const end = session.refs.tipOf(name);
  const isDeclaredAnew = actor === 'agent' ? showDeclarationsOf(session) : () => false;
  return () => session.refs.tipOf(name) !== end || (end !== undefined && isDeclaredAnew() && hasAnalysisStep(session, end));
}

const hasAnalysisStep = (session: LiveSession, end: string): boolean =>
  stepsSinceAncestor(session.log.records, end, session._cursor).steps.some(({ viewId }) => viewId.startsWith(ANALYSIS_VIEW_PREFIX));
