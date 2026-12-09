import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';
import type { VizToolResult } from './port.js';

export const HIDDEN_NOT_ERASED = 'Hidden, not erased — the statistics remember.';

/** `approved` is the host's own statement at the land (an approval of an adopt), never read from the arguments. */
export async function callPaths(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall?: AgentCallIdentity, correlationId?: string, approved: { readonly approval?: StatedApproval } = {}): Promise<VizToolResult> {
  switch (args['action']) {
    case 'list': {
      const list = session.paths({ includeArchived: args['includeArchived'] === true });
      return {
        ok: true,
        current: list.find((p) => p.active)?.name ?? null,
        paths: list,
        archived: session.paths({ includeArchived: true }).filter((p) => p.archived === true).length,
      };
    }
    case 'switch': {
      if (typeof args['name'] !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths switch requires a string name' };
      }
      return { ...session.switchPath(args['name'], source) };
    }
    case 'rename': {
      if (typeof args['name'] !== 'string' || typeof args['newName'] !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths rename requires string name and newName' };
      }
      return { ...session.renamePath(args['name'], args['newName'], source) };
    }
    case 'new': {
      const commitId = args['commitId'];
      const name = args['name'];
      if (typeof commitId !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths new requires a string commitId' };
      }
      if (name !== undefined && typeof name !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths new name, if present, must be a string' };
      }
      return { ...session.newPathAt(commitId, name, source) };
    }
    case 'archive': {
      if (typeof args['name'] !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths archive requires a string name' };
      }
      const res = session.archivePath(args['name'], { as: source });
      return res.ok ? { ...res, note: HIDDEN_NOT_ERASED } : { ...res };
    }
    case 'restore': {
      if (typeof args['name'] !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths restore requires a string name' };
      }
      return { ...session.restorePath(args['name'], { as: source }) };
    }
    case 'discard': {
      const commitId = args['commitId'];
      if (commitId !== undefined && typeof commitId !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths discard commitId, if present, must be a string' };
      }
      const res = session.discardFromHere({ ...(commitId !== undefined ? { at: commitId } : {}), as: source });
      return res.ok ? { ...res, note: HIDDEN_NOT_ERASED } : { ...res };
    }
    case 'adopt': {
      if (typeof args['name'] !== 'string') {
        return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'paths adopt requires a string name' };
      }
      return { ...(await session.adoptPath(args['name'], { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...(correlationId !== undefined ? { correlationId } : {}), ...approved })) };
    }
    default:
      return {
        ok: false,
        reason: 'PAYLOAD_INVALID',
        detail: 'paths action must be one of list|switch|rename|new|archive|restore|discard|adopt',
      };
  }
}
