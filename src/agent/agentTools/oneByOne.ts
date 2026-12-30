import type { ToolCall } from './types.js';

/** The calls of one turn, one after the other, and an answer for each. When `until` has ended, nobody waits any more, so no further call begins. */
export async function oneByOne<Answer>(
  calls: readonly ToolCall[], answer: (call: ToolCall, until?: AbortSignal) => Promise<Answer>, notDone: Answer, until?: AbortSignal,
): Promise<Answer[]> {
  const answers: Answer[] = [];
  for (const call of calls) answers.push(until?.aborted ? notDone : await answer(call, until));
  return answers;
}
