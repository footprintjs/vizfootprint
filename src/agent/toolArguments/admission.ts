import type { VizPortRefusal, VizTool } from '../port.js';
import { admit } from './admit.js';
import { refusalSentence } from './refusal.js';

export type ArgumentAdmission = { readonly args: Record<string, unknown> } | { readonly refusal: VizPortRefusal };

/**
 * One port's admission of a call's arguments. `served` is the tool list the
 * port's menu is cloned from, so the names a tool takes here are the names its
 * menu entry lists on this port, whatever options shaped that entry.
 *
 * Call it before the tool does anything: the refusal says nothing was changed.
 * A name the menu does not serve gets no arguments at all, so the port can
 * answer `UNKNOWN_TOOL` without reading what came with it.
 */
export function argumentAdmission(served: readonly VizTool[]) {
  const schemas = new Map(served.map((tool) => [tool.name, tool.inputSchema]));
  return (name: string, raw: unknown): ArgumentAdmission => {
    const schema = schemas.get(name);
    if (schema === undefined) return { args: {} };
    const admitted = admit(schema, raw);
    if ('args' in admitted) return admitted;
    return { refusal: { ok: false, reason: 'PAYLOAD_INVALID', detail: refusalSentence(name, admitted.refused) } };
  };
}
