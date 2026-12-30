/** WHAT STANDS IN THE LIST: one entry for each tool of the dashboard, for those that do something and for those that only look. */
import type { VizTool, VizToolResult, VizToolsPort } from '../agent/index.js';
import { approvalOf } from './actors.js';
import type { createAsk } from './ask.js';
import { brokeOff, type OnFault } from './brokeOff.js';
import type { HeldCalls } from './held.js';
import { namesIn } from './names.js';
import { toldOf } from './told.js';
import { underItsOwnName } from './refusals.js';
import { ACTIONS, LOOKS, SWEEPING, takesOf } from './tools.js';
import type { News } from './news.js';
import type { Action } from './types.js';

interface Parts {
  readonly ask: ReturnType<typeof createAsk>;
  readonly held: HeldCalls;
  readonly port: VizToolsPort;
  readonly news: Pick<News, 'isOver'>;
  readonly onFault: OnFault;
  /** The place where the dashboard stands, by its name in the state of the list. */
  readonly place: string;
  /** The name of a tool as Viz knows it, without what the page put before it. */
  readonly bare: (tool: string) => string;
}

export function createEntries({ ask, held, port, news, onFault, place, bare }: Parts) {
  const uses = [place];
  const namesToTell = (tool: string, input: unknown) => held.of(tool, input)?.names ?? namesIn(bare(tool), input);
  const actionOf = (tool: VizTool): Action => ({
    does: ACTIONS.get(bare(tool.name))!,
    takes: takesOf(bare(tool.name), tool),
    reads: uses,
    writes: uses,
    anyTime: !SWEEPING.has(bare(tool.name)),
    check: ({ input, by }) => (held.whyNot(tool.name, input, by)?.['detail'] as string | undefined) ?? underItsOwnName(tool.name, namesToTell(tool.name, input)),
    noted: (input) => namesToTell(tool.name, input),
    run: (input, step) => ask(tool.name, input, step),
    declined: (input, who) => held.decline(tool.name, input, approvalOf(who)),
    tells: (answer) => toldOf(answer as VizToolResult, news.isOver()),
  });
  const lookOf = (tool: VizTool): Action => ({
    does: LOOKS.get(bare(tool.name))!,
    takes: tool.inputSchema,
    anyTime: true,
    looks: (input) => port.call(tool.name, input).catch((cause: unknown) => Promise.reject(brokeOff(cause, onFault))),
  });
  return (tool: VizTool): Action => (ACTIONS.has(bare(tool.name)) ? actionOf(tool) : lookOf(tool));
}
