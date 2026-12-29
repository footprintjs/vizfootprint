import { vizAsTools, type VizPrepare, type VizPrepared, type VizToolCallContext, type VizToolsOptions, type VizToolsPort } from '../agent/index.js';
import type { InteractionSession } from '../session/index.js';
import { createAsk } from './ask.js';
import { OpenCalls } from './calls.js';
import { placeName } from './changes.js';
import { createEntries } from './entries.js';
import { HeldCalls } from './held.js';
import { hiding } from './hidden/index.js';
import { holding } from './holding.js';
import { followLog } from './news.js';
import { quietly } from './quietly.js';
import { takePlace } from './taken.js';
import { ACTIONS } from './tools.js';
import type { ActionList, Agent } from './types.js';

/** The options of `vizAsTools`. Only an assistant asks through a list, so nobody else can be named as the one who acts. */
export interface JoinActionListOptions extends Omit<VizToolsOptions, 'as'> {
  /** For the page: a call broke off, with this fault. The list and the assistant hear only that it did, as a fault can say anything. It is called and not waited for, so a promise that fails in it is yours to catch. */
  readonly onFault?: (fault: unknown) => void;
  /** Columns whose values an assistant must not learn, in whatever table. The list hides by name what it writes down, and it does not read the answers of Viz: name them here too. [What this covers](hidden/README.md). */
  readonly hidden?: readonly string[];
}

export interface JoinedActionList {
  /** The door for an assistant, as `vizAsTools` makes it. `port.tools()` has the long text for a model of each tool. */
  readonly port: VizToolsPort & VizPrepare;
  /** The tools that do something. The others stand in the list too, as something that only looks. */
  readonly names: readonly string[];
  /**
   * Reads a call and lands nothing, so that a person can look at it first. Hand what comes back to the list in place of the
   * input, under the same name, and give the list their yes for it. A yes for anything else is refused, and so is one for a
   * dashboard that stands elsewhere by then. Written down (`JSON`), it says only the names in it. The `context` is the one of `port.call`: a call that needs more of it than a name and a run goes this
   * way, also without a yes. Land it through the list alone: one that the page landed by itself was told already, and a list
   * can write it a second time.
   */
  hold(tool: string, input: unknown, context?: Partial<VizToolCallContext>): Promise<VizPrepared>;
  /**
   * The call that `hold` gave out, if this input is one. A rule of your page reads it for its question, and not the input: a list
   * can hand the rule a copy, and a model can write something that only looks like a held call.
   */
  held(input: unknown): VizPrepared | undefined;
  /**
   * The same assistant, and each of its calls is held when its turn comes. Hand this one to whatever makes the tools for a
   * model, and a rule of your page can ask a person about a call by `held`. `run` is the name that the list knows it by.
   */
  holding(agent: Agent, run?: string): Agent;
  /** Takes the actions out of the list again and stops listening. The session stays as it is. */
  leave(): void;
}

/** The name of a tool as Viz knows it, without what the page put before it. */
const bare = (tool: string): string => tool.slice(tool.search(/[^.-]*$/));

/**
 * Puts what a dashboard can do into an action list, and tells the list what people do on the charts. Join a session once.
 *
 * An assistant asks for an action in the list. The session judges it exactly as before, and its refusal is the answer. A
 * person clicks on a chart exactly as before: nothing stands between the click and the session, and the list hears of it
 * a moment later. A session saves what it always saved, but for two things. A call without a name gets one, and its commits
 * carry it. And of two calls with one name, the second is refused while the first is at work.
 */
export function joinActionList(session: InteractionSession, list: ActionList, { onFault, hidden, ...options }: JoinActionListOptions = {}): JoinedActionList {
  const prefix = options.namespace ?? 'viz';
  const port = hiding(vizAsTools(session, { ...options, as: 'agent' }), session, hidden);
  const acting = port.tools().filter(({ name }) => ACTIONS.has(bare(name)));
  const names = Object.freeze(acting.map(({ name }) => name));
  const action = names.find((name) => bare(name) === 'dispatch')!;
  const [calls, held] = [new OpenCalls(), new HeldCalls({ session, port, bare })];

  const undo = [takePlace(list, session, [prefix, action])];
  /** Once, and the last thing first. */
  const leave = (): void => undo.splice(0).reverse().forEach(quietly);
  try {
    const news = followLog(list, { session, calls, prefix, action });
    undo.push(news.stop);
    const ask = createAsk({ session, port, calls, held, news, onFault });
    const entryOf = createEntries({ ask, held, port, onFault, place: placeName(prefix), bare });
    for (const tool of [...acting, ...port.tools().filter(({ name }) => !names.includes(name))]) {
      const added = list.add(tool.name, entryOf(tool));
      undo.push(() => added.remove());
    }
    news.handOver(); // where the dashboard stands, if something happened on it before
  } catch (fault) {
    leave(); // half joined is not joined
    throw fault;
  }
  const hold = held.hold.bind(held);
  return Object.freeze({
    port,
    names,
    hold,
    held: held.shown.bind(held),
    holding: (agent: Agent, run?: string) => holding(agent, run, { isOwn: (action) => names.includes(action), hold, onFault }),
    leave,
  });
}
