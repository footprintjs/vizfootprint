import { parseCause } from '../../../cause/index.js';
import type { DeclareAnalysisOptions } from '../../types.js';

/**
 * WHAT THE CALL SAID, read once and held apart from the app's own objects (`../../../detach/README.md`).
 *
 * An act takes a while: it reads its rows, and the first one of a page waits for a download. The app goes on meanwhile
 * and may use its options or its cause for the next call. An act that looked at them again would run over another table
 * than the one it was asked for, or stand on the record under another actor.
 *
 * - Each option is read by its name, so one that the object inherits counts too.
 * - A cause the library cannot read is passed on as it is: the act throws where it always did, in the same words.
 * - The rows in `input` stay the app's own (`./heldRows.ts` says what becomes of them during that download).
 */
export function asCalled(opts: DeclareAnalysisOptions): DeclareAnalysisOptions {
  const { agentCall, def, input, table, cause, as, correlationId } = opts;
  const read = parseCause(cause);
  return { agentCall, def, input, table, as, correlationId, cause: read.ok ? read.cause : cause } satisfies Record<keyof DeclareAnalysisOptions, unknown>;
}
