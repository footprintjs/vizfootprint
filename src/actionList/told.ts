/**
 * HOW A CALL WENT, read from the answer of Viz, for the list. The answer itself is for the assistant that asked, as `say`. Of a
 * no, everybody else who listens to the list hears one word for the reason, as the sentence can name a path or a formula.
 */
import type { VizToolResult } from '../agent/index.js';
import type { Told } from './types.js';

const isSome = (landed: unknown): boolean => Array.isArray(landed) && landed.length > 0;

/** The word stands on the answer, or on the gap that the session filed for it. */
function reasonOf({ reason, gap }: VizToolResult): string {
  const word = reason ?? (gap as { readonly code?: unknown } | undefined)?.code;
  return typeof word === 'string' && word !== '' ? word : 'refused';
}

/** What changed is told as it lands, so nothing is left to say of that here. After the charts have left the list, nobody tells it. */
export function toldOf(answer: VizToolResult, isOver = false): Told {
  const changes = isOver ? 'not known' : {};
  if (answer['ok'] !== false) return { changes, say: answer };
  const isPart = isSome(answer['landed']) || isSome(answer['cleared']);
  return isPart ? { changes, failed: 'Only a part of it was done.', say: answer } : { refused: reasonOf(answer), say: answer };
}
