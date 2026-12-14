/** A server can share the browser's packet contract without mounting a chart. */
export { applyMeasurementUpdate } from './measurements.js';
export type { Full as MeasurementSnapshot } from '../pointer/screenPacket.js';
export { applyDashboardUpdate } from '../chartContext/apply.js';
export type {
  DashboardUpdate, DashboardSnapshot, ChartDescription, ChartSelection, ChartChannel,
  FacetDescription, FacetPanelDescription,
} from '../chartContext/snapshot.js';
export { CHART_DESCRIPTION_KEYS } from './keys.js';
export { measuredInstructions, visualAnswerInstructions, vizScreenInstructions,
  type Investigation, type VizScreenInstructionOptions } from '../pointer/screenInstructions.js';
export { vizScreenToolsMenu, screenFindingTool, screenFindingInstructions } from '../pointer/screenMenu.js';
export { SCREEN_FOCUS_LIMIT, type ScreenFocus, type ScreenSelection, type ScreenSubject } from '../pointer/screenFocus.js';
export { screenLeaders, type ScreenLeaders } from '../pointer/screenLeaders.js';
export type { ScreenAxis, ScreenChart } from '../pointer/screenFields.js';
export type { ScreenReadiness, ScreenReadRefusal, ScreenContextResult } from '../pointer/screenPacket.js';
export { stepWords } from '../pointer/captions.js';
export type { RecordedAct } from '../pointer/recordedAct.js';
export { recordWords } from '../pointer/recordWords.js';
export { planScreenPoint, type ScreenPointSubject, type ScreenPointRequest } from '../pointer/screenPointPlan.js';
export type { FieldWording } from '../pointer/fieldWording.js';
