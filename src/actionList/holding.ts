/**
 * AN ASSISTANT WHOSE CALLS ARE HELD BEFORE THE LIST SEES THEM. A rule of the page cannot wait, and reading a call takes a
 * moment. So each call is held when its turn comes, and not all of them at the start: a yes is for what was shown, and what
 * was done before may have changed that. After a call that was not done, the list tries none of the rest, so none is held.
 * After a yes it mostly tries none either. Nothing says so here, so the next one is still held.
 */
import type { VizPrepared, VizToolCallContext } from '../agent/index.js';
import type { OnFault } from './brokeOff.js';
import { quietly } from '../agent/quietly.js';
import type { Agent, Call, Calls } from './types.js';

type Asked = Extract<Call, { readonly ask: string }>;

/** A held call stands in a turn, and nowhere else. So it has no `ask`. With two dashboards, the one wraps what the other gave. */
export type HoldingAgent = Pick<Agent, 'look' | 'turn'>;

interface Parts {
  /** Whether it is an action of this dashboard. */
  readonly isOwn: (action: string) => boolean;
  readonly hold: (action: string, input: unknown, context: Partial<VizToolCallContext>) => Promise<VizPrepared>;
  /** Whether this held call was landed, and all of it was done. */
  readonly isDone: (action: string, input: unknown) => boolean;
  readonly onFault: OnFault;
}

/** It says that it is a held call, and none is known by this name. So the list gets a refusal, and nobody is asked. */
const NOT_HELD = Object.freeze({ held: 'could not be held' });

export function holding(agent: HoldingAgent, run: string | undefined, { isOwn, hold, isDone, onFault }: Parts): HoldingAgent {
  /** What nobody can read goes on as it came, and the list says so. */
  function isToHold(one: Call): one is Asked {
    try {
      return isOwn(one.ask!);
    } catch {
      return false;
    }
  }
  /** A call that could not be held never goes on as it came: a rule that asks by the held call would see none, and let it pass without a question. */
  const held = async (one: Asked): Promise<Asked> => {
    try {
      return { ...one, input: await hold(one.ask, one.input ?? {}, { ...(one.call !== undefined && { toolCallId: one.call }), ...(run !== undefined && { runId: run }) }) };
    } catch (fault) {
      quietly(() => onFault?.(fault));
      return { ...one, input: NOT_HELD };
    }
  };
  async function* inTurn(calls: Calls): AsyncGenerator<Call> {
    let goesOn = true;
    for await (const one of calls) {
      if (goesOn && isToHold(one)) {
        const its = await held(one);
        yield its;
        goesOn = isDone(its.ask, its.input);
      } else yield one;
    }
  }
  return Object.freeze({ look: (words) => agent.look(words), turn: (calls, ...more) => agent.turn(inTurn(calls), ...more) } satisfies HoldingAgent);
}
