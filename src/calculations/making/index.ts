/**
 * How a calculation is made. `readyMade.ts`, the same functions as an app imports them, is not here: loading that file
 * loads FootPrintJS too, and the ones who make a calculation in this folder's neighbours do without it until it runs.
 */
export { AnalysisDefError, defineAnalysis, validateAnalysisDef } from './defineAnalysis.js';
export type { AnalysisDef, DefinedAnalysis, ReadContext, RecordedRun, TestContext, TestDecl } from './definition.js';
