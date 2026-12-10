/**
 * ROWS ABOUT A PERSON'S YES OR NO on an act an agent asked for. The host holds the agent's call
 * (`prepare`), shows it to the person where it would happen (`onScreen` with `ask`,
 * `vizfootprint-ui/pointer`), and the person's answer to the ask lands it with their approval or
 * declines it.
 *
 * Neither row has an agent performance, by law: an approval is the host's statement about a
 * person. It enters beside the act, through the host's own door on a held call, and no tool
 * argument can state one. So "shows on screen" asks here whether the person answers ON the
 * screen (`judge.ts · judgeAsked`), from the pointer's own log.
 */
import type { VizPrepare, VizPrepared } from 'vizfootprint/agent';
import { locatePort } from '../../ui/src/contract/locate.js';
import { createPointer, onScreen, type FrameSource, type OnScreenAnswer, type PointerStage, type Spot } from '../../ui/src/pointer/index.js';
import type { AskedOnScreen } from './judge.js';
import type { Performance } from './measure.js';
import type { World } from './world.js';

const NO_TOOL = 'no tool takes an approval or a decline, and one named in a tool\'s arguments never reaches the record';

/** Where the bar of the South is: the page is jsdom, with no layout, so the pointer's `Where` port answers it. */
const SOUTH: Spot = { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };

/** A clock whose every frame is a second later, so a glide ends at its next frame. */
function quickFrames(): FrameSource {
  let now = 0;
  return { now: () => now, request: (run) => { queueMicrotask(() => run((now += 1000))); return () => undefined; } };
}

/** A stage that writes down what is drawn, in order: the pointer's own log. */
function writtenStage(log: string[]): PointerStage {
  return {
    arrow: () => undefined,
    label: (text) => void (text !== null && log.push(`says ${text}`)),
    band: () => undefined,
    press: () => void log.push('press'),
    highlight: (_box, text) => void log.push(`says ${text}`),
    clear: () => undefined,
  };
}

/** The agent's call, held by the host: a pick of the South on the bar chart, shown by `onScreen` and answered by the person. */
async function answerOnScreen(world: World, answer: OnScreenAnswer): Promise<AskedOnScreen> {
  const agent = world.agent as World['agent'] & VizPrepare;
  const held: VizPrepared = await agent.prepare('viz.dispatch', { verb: 'select', viewId: 'regions', field: 'region', value: 'South', intent: 'the South' }, { toolCallId: 'held-call' });
  const pointer: string[] = [];
  const commitsAtAsk: number[] = [];
  const port = onScreen(agent, {
    pointer: createPointer({ stage: writtenStage(pointer), where: () => SOUTH, frames: quickFrames(), reducedMotion: () => false }),
    views: (viewId) => (viewId === 'regions' ? { locate: locatePort(), element: '[data-chart="regions"]', shows: { x: 'region' }, bands: ['x'] } : undefined),
    ask: async () => {
      pointer.push('asked');
      commitsAtAsk.push(world.session.commits('anywhere').length);
      return answer;
    },
  });
  const commitsBefore = world.session.commits('anywhere').length;
  const shown = await port.prepare(held);
  if (shown.status !== 'ready') throw new Error('the call was refused before it could be held');
  const result = await shown.land();
  await world.store.refresh();
  const landed = world.session.commits('anywhere').slice(commitsBefore);
  return { pointer, landedBeforeAnswer: commitsAtAsk.some((count) => count !== commitsBefore), landed: landed.length, approvals: landed.map((commit) => commit.approval), answer, result };
}

export const APPROVAL_ACTS: Readonly<Record<string, Performance>> = {
  'approve-agent-act': {
    person: (w) => answerOnScreen(w, { approval: { by: 'user', approver: 'the analyst' } }),
    // the door the person used is handed an approval, not a reason; the act keeps the agent's own
    givesReason: false,
    tells: ['"approvedBy":"user"'],
    records: ['"approval":{"by":"user","approver":"the analyst"}'],
    missing: NO_TOOL,
  },
  'decline-agent-act': {
    person: (w) => answerOnScreen(w, { decline: { by: 'user', approver: 'the analyst', reason: 'not the South' } }),
    givesReason: true,
    tells: ['"declinedBy":"user"', 'not the South'],
    records: ['declined by user', 'not the South'],
    missing: NO_TOOL,
  },
};
