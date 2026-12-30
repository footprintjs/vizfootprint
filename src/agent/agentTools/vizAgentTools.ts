import type { InteractionSession } from '../../session/index.js';
import { VIZ_TOOL_OUTPUT_SCHEMAS } from '../compareResult.js';
import { ONLY_LOOKS } from '../toolMenu/onlyLooks.js';
import { bareToolName } from '../toolNames.js';
import { vizAsTools } from '../vizAsTools.js';
import { answering } from './answer.js';
import { oneByOne } from './oneByOne.js';
import type { ToolCall, VizAgentTools, VizAgentToolsOptions } from './types.js';
import { systemFor } from './words.js';
import { isError, NOT_DONE } from './wentWrong.js';

/**
 * The tools of a dashboard, ready for a model. They are those of `vizAsTools(session, options)`, with the same names, and
 * each act is the assistant's unless `as` says another. The shape is the one that FootTrail serves, so `mcpServer` of
 * `foottrailjs/mcp` puts them behind a server, and `putInPage` of `foottrailjs/page` into the page.
 */
export function vizAgentTools(session: InteractionSession, { context, outputSchemas, onFault, ...options }: VizAgentToolsOptions = {}): VizAgentTools {
  if ('pathEventPaging' in options && options.pathEventPaging) throw new Error('path-event paging requires a host-authorized delivery port');
  const port = vizAsTools(session, options);
  const menu = port.tools();
  const nameOf = new Map(menu.map(({ name }) => [bareToolName(name), name]));
  const checked = outputSchemas?.includes('compare') ? nameOf.get('compare') : undefined;
  const answer = answering({ session, port, context, onFault, checked });

  return Object.freeze({
    system: systemFor({ nameOf: (tool) => nameOf.get(tool)!, has: (tool) => nameOf.has(tool) }),
    tools: menu.map((tool) => ({
      ...tool,
      inputSchema: tool.inputSchema as VizAgentTools['tools'][number]['inputSchema'],
      ...(tool.name === checked && { outputSchema: structuredClone(VIZ_TOOL_OUTPUT_SCHEMAS.compare) as Record<string, unknown> }),
      annotations: { readOnlyHint: ONLY_LOOKS.has(bareToolName(tool.name)) },
    })),
    turn: (calls: readonly ToolCall[], until?: AbortSignal) => oneByOne(calls, answer, NOT_DONE, until),
    isError,
  });
}
