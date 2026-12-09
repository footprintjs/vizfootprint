import type { Actor } from '../cause/index.js';
import { parseAgentCall } from '../log/agentCall.js';
import type { InteractionSession } from '../session/index.js';
import { createSelectionHistoryReader, type SelectionHistoryGrant } from '../session/selectionHistoryReader.js';
import type { VizTool, VizToolCallContext } from './port.js';

/** One registration on one live port. A host can forward read() directly as tool-result text. */
export interface SelectionHistoryTool {
  readonly name: string;
  read(args?: unknown, context?: VizToolCallContext): string;
  dispose(): void;
}

export function selectionHistoryDescriptor(name: string): VizTool {
  return {
    name,
    description: 'Read granted committed scalar selections after a marker on this port. Other actors’ selections are identified by commit ID. To discard the unread interval and start at the current cursor, request rebaseline.',
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: { mode: { type: 'string', enum: ['changes', 'rebaseline'] }, after: { type: 'string', maxLength: 36 } },
      not: { required: ['mode', 'after'], properties: { mode: { const: 'rebaseline' } } },
    },
  };
}

const invalid = JSON.stringify({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'Expected a selection history read or an explicit rebaseline.' }, null, 1);

type Request = { mode: 'rebaseline' } | { mode: 'changes'; after?: string };

function parseRequest(args: unknown, context?: VizToolCallContext): Request | undefined {
  try {
    if (!parseAgentCall(context, { optional: true, hostContext: true }).ok) return undefined;
    if (args === null || typeof args !== 'object' || Array.isArray(args)) return undefined;
    const prototype = Object.getPrototypeOf(args);
    if (prototype !== null && prototype !== Object.prototype) return undefined;
    if (Reflect.ownKeys(args).some(key => key !== 'mode' && key !== 'after')) return undefined;

    const mode = Object.getOwnPropertyDescriptor(args, 'mode');
    const after = Object.getOwnPropertyDescriptor(args, 'after');
    if (mode?.value === 'rebaseline') return after ? undefined : { mode: 'rebaseline' };
    if ((mode && mode.value !== 'changes') || (after && typeof after.value !== 'string')) return undefined;
    return { mode: 'changes', after: after?.value };
  } catch {
    // Reflection can throw on an unavailable input. Only argument inspection is guarded.
    return undefined;
  }
}

/** The tool, and the port's own door to it: read a call's arguments now, answer it later (`prepare`, then the land). */
export interface SelectionHistoryDoor {
  readonly tool: SelectionHistoryTool;
  /** Read the arguments and context now, as `read` reads them; the returned answer reads the grant and moves the marker. */
  prepare(args?: unknown, context?: VizToolCallContext): () => string;
}

export function selectionHistoryDoor(
  session: InteractionSession, actor: Actor, name: string, current: () => SelectionHistoryGrant | undefined,
): SelectionHistoryDoor {
  const reader = createSelectionHistoryReader(session, () => {
    const grant = current();
    return grant?.reader === actor ? grant : undefined;
  });

  function prepare(args: unknown = {}, context?: VizToolCallContext): () => string {
    const request = parseRequest(args, context);
    return () => {
      if (!request) return invalid;
      return request.mode === 'rebaseline' ? reader.rebaseline() : reader.changes(request.after);
    };
  }

  const read = (args?: unknown, context?: VizToolCallContext): string => prepare(args, context)();
  return { tool: Object.freeze({ name, read, dispose: reader.dispose }), prepare };
}
