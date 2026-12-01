import { flowChart, FlowChartExecutor } from 'footprintjs';
import { chooseProjection, type WalkProjectionRun } from './prepare/decision.js';

/** Only admission and bounded projection run here. The synchronous host owns delivery. */
export async function prepareWalk<Admitted, Prepared>(
  admit: () => Admitted | undefined,
  project: (admitted: Admitted) => Prepared | undefined,
): Promise<Prepared | undefined> {
  let admitted: Admitted | undefined;
  let prepared: Prepared | undefined;
  const chart = flowChart<WalkProjectionRun>('Admit the scoped walk read', scope => {
    admitted = admit();
    scope.authorized = admitted !== undefined;
  }, 'admit')
    .addDeciderFunction('Check permission and exact native evidence', chooseProjection, 'check')
    .addFunctionBranch('project', 'Project the bounded walk result', () => { prepared = project(admitted!); })
    .addFunctionBranch('refuse', 'Withhold the walk result', () => undefined)
    .end()
    .build();
  await new FlowChartExecutor(chart).run();
  return prepared;
}
