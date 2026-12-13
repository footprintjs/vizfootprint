/** A server can share the browser's packet contract without mounting a chart. */
export { applyDashboardUpdate } from '../chartContext/apply.js';
export type { DashboardUpdate } from '../chartContext/store.js';
export type {
  DashboardSnapshot, ChartDescription, ChartSelection, ChartChannel,
  FacetDescription, FacetPanelDescription,
} from '../chartContext/types.js';
export { CHART_DESCRIPTION_KEYS } from './keys.js';
export { measuredInstructions, visualAnswerInstructions, vizScreenInstructions,
  type Investigation, type VizScreenInstructionOptions } from '../pointer/screenInstructions.js';
export { vizScreenToolsMenu } from '../pointer/screenMenu.js';
export type { ScreenFocus, ScreenSelection, ScreenSubject } from '../pointer/screenFocus.js';
export type { ScreenAxis, ScreenChart } from '../pointer/screenFields.js';
export type { ScreenReadiness } from '../pointer/screenBindings.js';
export type { ScreenReadRefusal } from '../pointer/screenRefusal.js';
export type { ScreenContextResult } from '../pointer/screenContext.js';
export { stepWords } from '../pointer/captions.js';
export type { RecordedAct } from '../pointer/placementOf.js';
export { recordWords } from '../pointer/recordWords.js';
