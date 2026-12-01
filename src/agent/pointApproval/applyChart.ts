import { flowChart, FlowChartExecutor } from 'footprintjs';
import type { DispatchResult } from '../../session/types.js';
import { chooseReservedApproval, type ApprovalRun } from './application/decision.js';

/** Model the host's reservation and execution. The final native write stays in its synchronous owner. */
export async function runPointApplication(
  reserve: () => (() => Promise<DispatchResult | undefined>) | undefined,
): Promise<DispatchResult | undefined> {
  let apply: (() => Promise<DispatchResult | undefined>) | undefined;
  let result: DispatchResult | undefined;
  let failure: { error: unknown } | undefined;
  const chart = flowChart<ApprovalRun>('Reserve the approved point', scope => {
    apply = reserve();
    scope.reserved = apply !== undefined;
  }, 'reserve')
    .addDeciderFunction('Check the reservation', chooseReservedApproval, 'checkReservation')
    .addFunctionBranch('apply', 'Apply the reserved point', async () => {
      try {
        result = await apply!();
      } catch (error) {
        failure = { error };
      }
    })
    .addFunctionBranch('refuse', 'Leave the point unapplied', () => undefined)
    .end()
    .build();
  await new FlowChartExecutor(chart).run();
  if (failure) throw failure.error;
  return result;
}
