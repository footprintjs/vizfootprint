/**
 * The gesture tools' routing: one prepared call per tool, or `undefined` for a
 * name that is not one. A tool the host did not ask for is not on the menu, so
 * the port never routes a call to it (`UNKNOWN_TOOL`).
 */
import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import type { InteractionSession } from '../../session/index.js';
import type { VizPrepared } from '../port.js';
import { prepareClearAll } from './clearAll.js';
import { prepareHover } from './hover.js';
import type { VizGestureTool } from './menu.js';
import { prepareOpen } from './open.js';
import { prepareRows } from './rows.js';
import { prepareStep } from './step.js';

export function gestureRoute(session: InteractionSession, source: Actor, served: readonly VizGestureTool[] | undefined) {
  const on = new Set<string>(served ?? []);
  return (route: string | undefined, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): VizPrepared | Promise<VizPrepared> | undefined => {
    if (route === undefined || !on.has(route)) return undefined;
    switch (route as VizGestureTool) {
      case 'step':
        return prepareStep(session, source, args, agentCall);
      case 'clear_all':
        return prepareClearAll(session, source, args, agentCall, correlationId);
      case 'open':
        return prepareOpen(session, source, args, agentCall, correlationId);
      case 'rows':
        return prepareRows(session, args);
      case 'hover':
        return prepareHover(session, args);
    }
  };
}
