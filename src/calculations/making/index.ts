/**
 * How a calculation is made. `readyMade.ts`, which holds the functions as an app imports them, is not here: it needs the
 * folders beside this one, which need this index, and loading it loads FootPrintJS.
 */
export { AnalysisDefError, defineAnalysis, validateAnalysisDef } from './defineAnalysis.js';
export type { AnalysisDef, DefinedAnalysis, ReadContext, RecordedRun, TestContext, TestDecl } from './definition.js';
