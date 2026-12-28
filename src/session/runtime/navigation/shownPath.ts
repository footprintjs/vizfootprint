import type { IsReplaced } from '../../shownAnalysis.js';
import type { LiveSession } from '../state.js';

/** Holds which steps an adopt of the path of this name has. Where the path ends says it, while this session stands where it stands. */
export function showPathOf(session: LiveSession, name: string): IsReplaced {
  const end = session.refs.tipOf(name);
  return () => session.refs.tipOf(name) !== end;
}
