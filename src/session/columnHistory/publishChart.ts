import { flowChart, FlowChartExecutor } from 'footprintjs';
import { choosePublication, type PublicationFacts, type PublicationScope } from './publication/decision.js';

function publicationChart(facts: PublicationFacts) {
  return flowChart<PublicationScope>('Read cut facts', scope => Object.assign(scope, facts), 'cut')
    .addDeciderFunction('Check the native cut', choosePublication, 'checkCut')
    .addFunctionBranch('admit', 'Admit publication', scope => { scope.allowed = true; })
    .addFunctionBranch('refuse', 'Withhold publication', scope => { scope.allowed = false; })
    .end()
    .build();
}

export async function mayPublishColumn(facts: PublicationFacts): Promise<boolean> {
  const run = new FlowChartExecutor(publicationChart(facts));
  await run.run();
  return run.getSnapshot().sharedState.allowed === true;
}
