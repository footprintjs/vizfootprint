// @standalone — keep this entry independent of shared chart chunks.
/**
 * vizfootprint/ui/pointer — an on-screen pointer that shows an act where it
 * happens: an arrow glides to the place, performs the gesture, and the act
 * lands at the press. It only shows: it never dispatches and holds no session;
 * `onScreen` wraps an agent's tool port so each act a call makes is shown first.
 * Its own entry point, loaded with a dynamic `import()` by a host that needs
 * it, so an app that never shows an act never bundles it. See README.md.
 */
export { createPointer, LANDS_ON, SAME_PLACE } from './play.js';
export { domStage, LINGER_MS } from './domStage.js';
export type { DomStage, DomStageOptions } from './domStage.js';
export { whereOnPage } from './where.js';
export type { PageRoot } from './where.js';
export { SPEEDS, TIMES, animate, easeCubicInOut } from './motion.js';
export type { Motion } from './motion.js';
export { placementOf, cssString, NO_PLACEMENT_REASONS } from './placementOf.js';
export type { LooksAtAct, NoPlacementReason, PlacementAnswer, RecordedAct, StepAct, ViewLookup, ViewOnScreen, ZoomAxis } from './placementOf.js';
export type { ConditionPanelLookup } from './conditionPlace.js';
export { onScreen } from './onScreen.js';
export type { OnScreenOptions, OnScreenPort, ShownOnScreen } from './onScreen.js';
export type { StepCaption, StepCount } from './captions.js';
export type { AskStatus, OnScreenAnswer, OnScreenApproval, OnScreenAsking } from './ask.js';
export type {
  FrameSource,
  Gesture,
  LandingStatus,
  Placement,
  PlayOptions,
  PlayResult,
  PlayStatus,
  Pointer,
  PointerOptions,
  PointerStage,
  PointerTarget,
  PointResult,
  Shown,
  Speed,
  Spot,
  WaitOptions,
  WaitResult,
  Where,
} from './types.js';
export { createVizScreenTools } from './screenTools.js';
export { vizScreenToolsMenu } from './screenMenu.js';
export { measuredInstructions, visualAnswerInstructions, vizScreenInstructions, type VizScreenInstructionOptions, type Investigation } from './screenInstructions.js';
export type { ScreenToolsOptions, VizScreenTools, ShownMark } from './screenTools.js';
export type { ScreenAxis, ScreenChart } from './screenFields.js';
export type { ScreenReadiness } from './screenBindings.js';
export { SCREEN_FOCUS_LIMIT, type ScreenFocus, type ScreenSelection, type ScreenSubject } from './screenFocus.js';
export { screenLeaders, type ScreenLeaders } from './screenLeaders.js';
export { createVizScreenContext } from './screenContext.js';
export type { VizScreenContext, ScreenContextRead, ScreenContextResult } from './screenContext.js';
export type { ScreenReadRefusal } from './screenRefusal.js';
export { createVizChartActions, type VizChartActions, type VizChartAction, type VizChartActionsOptions } from './chartActions.js';
export type { BarScreen, BarFrame, MarkScreen, MarkFrame, ScreenMark } from '../contract/locate.js';
export { attachHighcharts, type HighchartsBars } from './adapters/highcharts.js';
export { attachVisx, type VisxBars } from './adapters/visx.js';
export { createVizDashboardAssistant } from './screenAssistant.js';
export { planScreenPoint, type ScreenPointSubject, type ScreenPointRequest } from './screenPointPlan.js';
export type { FieldWording } from './fieldWording.js';
export { screenFindingTool, screenFindingInstructions } from './screenMenu.js';
