/**
 * AN ASSISTANT WHOSE CALLS ARE HELD BEFORE THE LIST SEES THEM. A rule of the page cannot wait, and reading a call takes a
 * moment. So each call is held when its turn comes, and not all of them at the start: a yes is for what was shown, and what
 * was done before may have changed that. It is an assistant like the one it was made from, and fits wherever that one does.
 */
import type { VizPrepared, VizToolCallContext } from '../agent/index.js';
import type { OnFault } from './brokeOff.js';
import { quietly } from './quietly.js';
import type { Agent, Call, Calls } from './types.js';

type Asked = Extract<Call, { readonly ask: string }>;
const isAsked = (one: Call): one is Asked => one.ask !== undefined;

interface Parts {
  /** Whether it is an action of this dashboard. */
  readonly isOwn: (action: string) => boolean;
  readonly hold: (action: string, input: unknown, context: Partial<VizToolCallContext>) => Promise<VizPrepared>;
  readonly onFault: OnFault;
}

/** It says that it is a held call, and none is known by this name. So the list gets a refusal, and nobody is asked. */
const NOT_HELD = Object.freeze({ held: 'could not be held' });

export function holding(agent: Agent, run: string | undefined, { isOwn, hold, onFault }: Parts): Agent {
  /** A call that could not be held never goes on as it came: a rule that asks by the held call would see none, and let it pass without a question. */
  const held = async (one: Asked): Promise<Call> => {
    try {
      return { ...one, input: await hold(one.ask, one.input ?? {}, { ...(one.call !== undefined && { toolCallId: one.call }), ...(run !== undefined && { runId: run }) }) };
    } catch (fault) {
      quietly(() => onFault?.(fault));
      return { ...one, input: NOT_HELD };
    }
  };
  async function* inTurn(calls: Calls): AsyncGenerator<Call> {
    for await (const one of calls) yield isAsked(one) && isOwn(one.ask) ? await held(one) : one;
  }
  return Object.freeze({ ...agent, turn: (calls, ...more) => agent.turn(inTurn(calls), ...more) } satisfies Agent);
}
