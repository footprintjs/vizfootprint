/**
 * ONE ROW, MEASURED. Real worlds are opened, the real gesture and the real tool call are made,
 * and the answers are read back; `judge.ts` holds the rule each cell is judged by.
 *
 * A row is measured in two worlds that start the same:
 *   - the PERSON's world, where the gesture is made through the screen store (or the session
 *     door, or a mounted component, when the store has no door for it), as `user`;
 *   - the AGENT's world, where the agent's tool calls are made, as `agent`.
 */
import {
  actorsNamed,
  clausesByView,
  gained,
  journalKinds,
  judgeAgentCan,
  judgeAsked,
  judgeOnScreen,
  judgeReaches,
  judgeRecorded,
  linkedCharts,
  reasonOf,
  recordNow,
  refusal,
  screenWords,
  stateOf,
  unique,
  type AskedOnScreen,
  type Call,
  type Measured,
  type Reach,
} from './judge.js';
import { openScreen, type LiveScreen, type Screen } from './screen.js';
import { openWorld, type ActsPage, type ToolResult, type World } from './world.js';

export type { Measured } from './judge.js';

export interface MeasuredRow {
  readonly recorded: Measured;
  readonly reaches: Measured;
  readonly agentCan: Measured;
  readonly onScreen: Measured;
  /** Every kind of act the opt-in journal gained from the person's gesture or the agent's call. */
  readonly journalKinds: readonly string[];
  /** Every kind of selection the person's gesture handed the store, from a chart or directly. */
  readonly emitted: readonly string[];
}

/** How one row is performed. Data about the row (its words, its doors, its cells) lives in `table.ts`. */
export interface Performance {
  /** A world other than the fixture's, for a gesture the fixture cannot hold. */
  readonly open?: () => Promise<World>;
  /** Brings both worlds to the place the gesture starts from. Made as the person. */
  readonly setup?: (world: World) => Promise<void>;
  /**
   * The person's gesture. May answer with one sentence about what the mounted component did on
   * its own (a sort inside the table, say): that is on the screen, and it is not in the store.
   * A person's yes or no on an agent's held call answers what the pointer showed instead
   * (`AskedOnScreen`): "shows on screen" is then judged by `judgeAsked`.
   */
  readonly person: (world: World, screen: LiveScreen) => Promise<string | void | AskedOnScreen>;
  /** True when the door the person used is handed a reason (a `cause.intent`). */
  readonly givesReason: boolean;
  /** What an agent has to be told to know what changed: each must appear in an answer it gets. */
  readonly tells: readonly string[];
  /** What the record has to hold for the entry to be this gesture and not another: each must be in an added entry. */
  readonly records?: readonly string[];
  /**
   * The parts of the screen the gesture is about, each with the facts of `tells` it must say
   * (none: it must change). A fact of `tells` named here and not in `tells` is refused.
   */
  readonly shows?: Readonly<Record<string, readonly string[]>>;
  /** A fact of `tells` in the words the screen writes it in, where the default rule (`judge.ts · screenWords`) does not give them. */
  readonly drawn?: Readonly<Record<string, string>>;
  /** What the session has to hold after the gesture for it to have happened at all: each must be in the person's state. */
  readonly holds?: readonly string[];
  /**
   * The agent's tool calls: the shortest sequence of the port's existing tools that reaches the
   * person's end state, or the nearest one when none does. `reason` is the reason the person's
   * gesture recorded, so that the agent can give the same one. Stop at the first refused call.
   */
  readonly agent?: (world: World, reason: string | undefined) => Promise<unknown>;
  /** With no `agent`: what no existing tool can do, so that no sequence of them reaches the act. */
  readonly missing?: string;
}

/** A row's own words refused before it runs: a fact named for the screen that the row does not tell, or no word on a missing tool. */
function checked(how: Performance): Performance {
  const told = new Set(how.tells);
  const strays = [...Object.values(how.shows ?? {}).flat(), ...Object.keys(how.drawn ?? {})].filter((fact) => !told.has(fact));
  if (strays.length > 0) throw new Error(`the row names for the screen what it does not tell: ${strays.join(', ')}`);
  if ((how.agent === undefined) === (how.missing === undefined)) throw new Error('a row has either an agent performance or the sentence `missing`, never both or neither');
  return how;
}

// ── one row, measured ───────────────────────────────────────────────────────────

/** The store, with every selection handed to `emit` noted by its kind. */
function listeningTo(store: World['store'], emitted: string[]): World['store'] {
  const heard = Object.create(store) as { emit: World['store']['emit'] };
  heard.emit = (viewId, emission, intent) => {
    emitted.push(emission.encoding.kind);
    return store.emit(viewId, emission, intent);
  };
  return heard as World['store'];
}

const newActs = (before: ActsPage, after: ActsPage): ActsPage => {
  const seen = new Set(before.acts.map((act) => String(act['id'])));
  return { status: after.status, acts: after.acts.filter((act) => !seen.has(String(act['id']))) };
};

/** Each linked chart a filter now reaches, with the rows its own window keeps (`null`: the window refuses). */
async function withRowCounts(world: World, linked: readonly Reach[]): Promise<Reach[]> {
  return Promise.all(linked.map(async (reach) => {
    if (!reach.response.split('+').includes('filter')) return reach;
    const window = await world.session.viewQuery({ viewId: reach.viewId });
    if (window.ok && window.notJudged !== undefined) return { ...reach, notJudged: window.notJudged.map((n) => n.table) };
    return { ...reach, rowCount: window.ok ? window.count : null };
  }));
}

export async function measure(row: Performance): Promise<MeasuredRow> {
  const how = checked(row);
  const open = how.open ?? (() => openWorld());
  const opened = await open();
  await how.setup?.(opened);
  const emitted: string[] = [];
  const person: World = { ...opened, store: listeningTo(opened.store, emitted) };
  const personLive = openScreen(person);
  const screenBefore = await personLive.draw();
  const look = (await person.agent.call('viz.whats_here')) as { asOf: string };
  await person.readActs();
  const recentBefore = person.recentActs();
  const standing = person.selectionChanges();
  const recordBefore = await recordNow(person);
  const clausesBefore = clausesByView(person);
  const selectingBefore = person.store.getState().selections.map((s) => s.viewId);

  const done = (await how.person(person, personLive)) ?? undefined;
  const local = typeof done === 'string' ? done : undefined;
  const asked = typeof done === 'object' ? done : undefined;

  const personScreen = await personLive.draw();
  const recordAfter = await recordNow(person);
  const own = unique([...selectingBefore, ...person.store.getState().selections.map((s) => s.viewId)]);
  const linked = await withRowCounts(person, linkedCharts(person, clausesBefore, clausesByView(person), own));
  const delta = (await person.agent.call('viz.whats_here', { since: look.asOf })) as Record<string, unknown>;
  const page = await person.readActs();
  const recent = newActs(recentBefore, person.recentActs());
  const changes = standing['status'] === 'ready' ? person.selectionChanges(String(standing['to'])) : { status: 'was unavailable', reason: standing['reason'] };
  let whyNames = 0;
  for (const reach of linked) {
    const answer = (await person.agent.call('viz.why', { target: { kind: 'chart', viewId: reach.viewId } })) as { ok?: boolean; commits?: readonly unknown[] };
    if (answer.ok === true && (answer.commits?.length ?? 0) > 0) whyNames += 1;
  }
  const personState = await stateOf(person);
  const labels = Object.fromEntries(person.store.getState().views.map((view) => [view.viewId, view.label ?? view.viewId]));
  const words = (fact: string): string => screenWords(fact, labels, how.drawn ?? {});
  personLive.close();
  person.store.dispose();

  let calls: Call[] | undefined;
  let actors: string[] = [];
  let agentState: Record<string, unknown> | undefined;
  let agentScreen: Screen | undefined;
  let agentKinds: string[] = [];
  let agentReasonLost = false;
  if (how.agent !== undefined) {
    const agent = await open();
    await how.setup?.(agent);
    const agentLive = openScreen(agent);
    await agentLive.draw();
    const agentBefore = await recordNow(agent);
    const handed: string[] = [];
    const made: Call[] = [];
    const heardAgent: World = {
      ...agent,
      agent: {
        tools: () => agent.agent.tools(),
        call: async (...given: Parameters<World['agent']['call']>) => {
          const args = (given[1] ?? {}) as { intent?: unknown; verb?: unknown; action?: unknown };
          if (typeof args.intent === 'string') handed.push(args.intent);
          const answer = (await agent.agent.call(...given)) as ToolResult;
          const refused = refusal(answer);
          const what = args.verb ?? args.action;
          made.push({ name: `${given[0]}${typeof what === 'string' ? ` ${what}` : ''}`, ...(refused !== undefined ? { refused } : {}) });
          return answer;
        },
      } as World['agent'],
    };
    await how.agent(heardAgent, reasonOf(recordBefore, recordAfter));
    calls = made;
    agentScreen = await agentLive.draw();
    agentState = await stateOf(agent);
    const agentAfter = await recordNow(agent);
    const kept = gained(agentBefore, agentAfter);
    agentReasonLost = made.every((call) => call.refused === undefined) && handed.some((reason) => !kept.includes(JSON.stringify(reason)));
    agentKinds = journalKinds(agentBefore, agentAfter);
    actors = actorsNamed(agentBefore, agentAfter);
    agentLive.close();
    agent.store.dispose();
  }

  const agentCan = judgeAgentCan(calls, how.missing, personState, agentState, how.holds ?? [], actors);
  const titles = Object.fromEntries(Object.entries(labels).flatMap(([viewId, label]) => [[`chart ${viewId}`, label], [`editor of ${viewId}`, label]]));
  return {
    recorded: judgeRecorded(recordBefore, recordAfter, how.givesReason, how.records ?? [], agentReasonLost),
    reaches: judgeReaches(delta, page, recent, changes, how.tells, linked, whyNames, look),
    agentCan,
    onScreen: asked !== undefined ? judgeAsked(asked, screenBefore, personScreen) : judgeOnScreen(
      screenBefore,
      personScreen,
      { screen: agentScreen, refused: calls?.some((call) => call.refused !== undefined) ?? false, reached: agentCan.is === 'yes' },
      local,
      how.tells.map(words),
      Object.fromEntries(Object.entries(how.shows ?? {}).map(([part, facts]) => [part, facts.map(words)])),
      titles,
    ),
    journalKinds: unique([...journalKinds(recordBefore, recordAfter), ...agentKinds]).sort(),
    emitted: unique(emitted).sort(),
  };
}
