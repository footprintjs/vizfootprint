/**
 * ONE ROW, MEASURED. Real worlds are opened, the real gesture and the real tool call are made,
 * and the answers are read back; `judge.ts` holds the rule each cell is judged by.
 *
 * A row is measured in two worlds that start the same:
 *   - the PERSON's world, where the gesture is made through the screen store (or the session
 *     door, or a mounted component, when the store has no door for it), as `user`;
 *   - the AGENT's world, where a tool call is made, as `agent`.
 */
import {
  clausesByView,
  gained,
  journalKinds,
  judgeAgentCan,
  judgeOnScreen,
  judgeReaches,
  judgeRecorded,
  linkedCharts,
  reasonOf,
  recordNow,
  refusal,
  stateOf,
  unique,
  type Measured,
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
   */
  readonly person: (world: World, screen: LiveScreen) => Promise<string | void>;
  /** True when the door the person used is handed a reason (a `cause.intent`). */
  readonly givesReason: boolean;
  /** What an agent has to be told to know what changed: each must appear in an answer it gets. */
  readonly tells: readonly string[];
  /** What the record has to hold for the entry to be this gesture and not another: each must be in an added entry. */
  readonly records?: readonly string[];
  /** The parts of the screen the gesture is about: each must be among the parts that change. */
  readonly shows?: readonly string[];
  /** What the session has to hold after the gesture for it to have happened at all: each must be in the person's state. */
  readonly holds?: readonly string[];
  /**
   * The agent's tool call (or calls). Absent: no tool performs this act. `reason` is the reason
   * the person's gesture recorded, so that the agent can give the same one.
   */
  readonly agent?: (world: World, reason: string) => Promise<ToolResult>;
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

export async function measure(how: Performance): Promise<MeasuredRow> {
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

  const local = (await how.person(person, personLive)) ?? undefined;

  const personScreen = await personLive.draw();
  const recordAfter = await recordNow(person);
  const own = unique([...selectingBefore, ...person.store.getState().selections.map((s) => s.viewId)]);
  const linked = linkedCharts(person, clausesBefore, clausesByView(person), own);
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
  personLive.close();
  person.store.dispose();

  let result: ToolResult | undefined;
  let agentState: Record<string, string> | undefined;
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
    const heardAgent: World = {
      ...agent,
      agent: {
        tools: () => agent.agent.tools(),
        call: (...given: Parameters<World['agent']['call']>) => {
          const reason = (given[1] as { intent?: unknown } | undefined)?.intent;
          if (typeof reason === 'string') handed.push(reason);
          return agent.agent.call(...given);
        },
      } as World['agent'],
    };
    result = await how.agent(heardAgent, reasonOf(recordBefore, recordAfter));
    agentScreen = await agentLive.draw();
    agentState = await stateOf(agent);
    const agentAfter = await recordNow(agent);
    const kept = gained(agentBefore, agentAfter);
    agentReasonLost = refusal(result) === undefined && handed.some((reason) => !kept.includes(JSON.stringify(reason)));
    agentKinds = journalKinds(agentBefore, agentAfter);
    agentLive.close();
    agent.store.dispose();
  }

  return {
    recorded: judgeRecorded(recordBefore, recordAfter, how.givesReason, how.records ?? [], agentReasonLost),
    reaches: judgeReaches(delta, page, recent, changes, how.tells, linked, whyNames),
    agentCan: judgeAgentCan(result, personState, agentState, how.holds ?? []),
    onScreen: judgeOnScreen(screenBefore, personScreen, agentScreen, result !== undefined && refusal(result) !== undefined, local, how.shows ?? []),
    journalKinds: unique([...journalKinds(recordBefore, recordAfter), ...agentKinds]).sort(),
    emitted: unique(emitted).sort(),
  };
}
