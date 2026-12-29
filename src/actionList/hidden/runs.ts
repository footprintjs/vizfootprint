/**
 * WHAT OTHERS MADE. A call that runs a calculation by its id says nothing of what it reads, and one that the page or a person
 * made can read a hidden column. An assistant could then pick one row and run it: the mean of one row is its value. So an
 * assistant runs what an assistant declared, as those calls went through the same door. To adopt a path makes its steps again,
 * and these can run such a calculation too.
 */
import type { InteractionSession } from '../../session/index.js';

interface Asked {
  readonly analysisId?: unknown;
  readonly def?: unknown;
  readonly action?: unknown;
}

export function runsWhatOthersMade(session: Pick<InteractionSession, 'analysisDeclaredBy'>, call: unknown): boolean {
  const { analysisId, def, action }: Asked = typeof call === 'object' && call !== null ? call : {};
  if (action === 'adopt') return true;
  if (typeof analysisId !== 'string' || def !== undefined) return false;
  const declared = session.analysisDeclaredBy(analysisId);
  return declared !== undefined && !(declared.by === 'act' && declared.actor === 'agent');
}
