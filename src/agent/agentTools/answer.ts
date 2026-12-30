/** ONE CALL, ONE ANSWER. A model can send anything and a host can break, so whatever happens here ends as an answer. */
import { landedBefore } from '../../session/landedThrow.js';
import type { InteractionSession } from '../../session/index.js';
import { checkVizResult } from '../compareResult.js';
import type { VizToolResult, VizToolsPort } from '../port.js';
import { quietly } from '../quietly.js';
import type { ToolCall, VizAgentToolsOptions } from './types.js';
import { brokeOff } from './wentWrong.js';

interface Parts extends Pick<VizAgentToolsOptions, 'context' | 'onFault'> {
  readonly session: InteractionSession;
  readonly port: VizToolsPort;
  /** The name of the tool whose answer is checked, when one is. */
  readonly checked: string | undefined;
}

function fitting(answer: VizToolResult): VizToolResult {
  const result = checkVizResult('compare', answer);
  if (!result.ok) throw new Error(`The answer does not fit its schema: ${result.problems.join(', ')}.`);
  return result.value;
}

export const answering = ({ session, port, context, onFault, checked }: Parts) => async (call: ToolCall): Promise<VizToolResult> => {
  const filedBefore = session.gapLedger.size;
  try {
    const { name, input } = call;
    const answer = await port.call(name, input, await context?.(call));
    // as JSON writes it, so an assistant in the page and one behind a server read the same
    return JSON.parse(JSON.stringify(name === checked ? fitting(answer) : answer)) as VizToolResult;
  } catch (fault) {
    quietly(() => onFault?.(fault));
    return brokeOff(landedBefore(session.gapLedger.rows().slice(filedBefore), fault));
  }
};
