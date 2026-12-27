/**
 * WHAT A CALCULATION NEEDS OF ITS TWO PACKAGES. footprintjs draws and runs its flowchart, foottrace reads the record
 * the run left. A page that calculates nothing never downloads this file: `./index.ts` loads it on first need. Only
 * the functions an app makes a calculation with bring it along (`../making/readyMade.ts`).
 */
export { flowChart, FlowChartExecutor } from 'footprintjs';
export { commitValueAt, keysReadFromExecutionTree, sliceForKey, sliceToJSON } from 'foottrace';
