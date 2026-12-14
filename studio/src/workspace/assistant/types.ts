import type { DashboardContext, DashboardSnapshot, DashboardUpdate } from 'vizfootprint-ui/context';
import type { createVizDashboardAssistant } from 'vizfootprint-ui/pointer';

type Native = ReturnType<typeof createVizDashboardAssistant<DashboardSnapshot, DashboardUpdate>>;

/** Scope belongs to the host. Include the viewer, conversation, dataset and grant epoch. */
export type WorkspaceAssistantOptions = Parameters<typeof createVizDashboardAssistant>[1] & {
  readonly scope: () => string | null;
};

/** Local authority for one sheet. Never accept this object from a model or another client. */
export interface WorkspaceLease {
  /** Cancel waiting work on a switch, explicit reset or disposal. Check current after any await. */
  readonly signal: AbortSignal;
  current(): boolean;
  /** Run a synchronous effect only if still current. Returns whether the effect was entered. */
  commit(effect: () => void): boolean;
}

export type WorkspaceTurn = ReturnType<Native['prepare']> & WorkspaceLease;
export type WorkspaceMeasuredTurn = Awaited<ReturnType<Native['prepareWithMeasurements']>> & WorkspaceLease;

export interface WorkspaceSheetAssistant extends Omit<Native, 'prepare' | 'prepareWithMeasurements'> {
  prepare(...args: Parameters<Native['prepare']>): WorkspaceTurn;
  prepareWithMeasurements(...args: Parameters<Native['prepareWithMeasurements']>): Promise<WorkspaceMeasuredTurn>;
}

export interface WorkspaceAssistant {
  /** Switch synchronously before rendering the newly active pane. null parks all sheets. */
  activate(sheetId: string | null): void;
  /** One live binding per sheet. Dispose it before reusing a sheet ID. */
  bind(sheetId: string, dashboard: DashboardContext, options: WorkspaceAssistantOptions): WorkspaceSheetAssistant;
  /** For external proposals only. Use the measured turn itself for chart evidence. */
  lease(sheetId: string): WorkspaceLease | null;
  /** Call on grant or session replacement, even if the same ID may return. */
  reset(sheetId: string): void;
  dispose(): void;
}
