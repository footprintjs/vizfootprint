/**
 * ROWS ABOUT A PERSON'S YES OR NO on an act an agent asked for. The host holds the agent's call
 * (`prepare`), shows it to the person, and lands it with the person's approval or declines it.
 *
 * Neither row has an agent performance, by law: an approval is the host's statement about a
 * person. It enters beside the act, through the host's own door on a held call, and no tool
 * argument can state one.
 */
import type { VizPrepare, VizPrepared } from 'vizfootprint/agent';
import type { Performance } from './measure.js';
import type { World } from './world.js';

const NO_TOOL = 'no tool takes an approval or a decline, and one named in a tool\'s arguments never reaches the record';

type Ready = Extract<VizPrepared, { status: 'ready' }> & Required<Pick<Extract<VizPrepared, { status: 'ready' }>, 'decline'>>;

/** The agent's call, held by the host and not landed: a pick of the South on the bar chart. */
async function held(world: World): Promise<Ready> {
  const prepared = await (world.agent as World['agent'] & VizPrepare).prepare(
    'viz.dispatch',
    { verb: 'select', viewId: 'regions', field: 'region', value: 'South', intent: 'the South' },
    { toolCallId: 'held-call' },
  );
  if (prepared.status !== 'ready' || prepared.decline === undefined) throw new Error('the call was refused before it could be held');
  return prepared as Ready;
}

export const APPROVAL_ACTS: Readonly<Record<string, Performance>> = {
  'approve-agent-act': {
    person: async (w) => {
      await (await held(w)).land({ approval: { by: 'user', approver: 'the analyst' } });
      await w.store.refresh();
    },
    // the door the person used is handed an approval, not a reason; the act keeps the agent's own
    givesReason: false,
    tells: ['"approvedBy":"user"'],
    records: ['"approval":{"by":"user","approver":"the analyst"}'],
    missing: NO_TOOL,
  },
  'decline-agent-act': {
    person: async (w) => {
      (await held(w)).decline({ by: 'user', approver: 'the analyst', reason: 'not the South' });
      await w.store.refresh();
    },
    givesReason: true,
    tells: ['"declinedBy":"user"', 'not the South'],
    records: ['declined by user', 'not the South'],
    missing: NO_TOOL,
  },
};
