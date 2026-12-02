import type { VizTool } from '../port.js';
import { createToolNameMap, type VizToolNameStyle } from '../toolNames.js';
import type { WalkAddress } from '../../session/walkSelection/source.js';

export const maxAddress = 128;
const maxArguments = 2_048;
const readId = /^w-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}-[0-9a-z]{1,11}$/;

export type WalkRequest =
  | { readonly kind: 'summary'; readonly viewId: string }
  | { readonly kind: 'start'; readonly address: WalkAddress }
  | { readonly kind: 'page'; readonly read: string; readonly offset: number };

export function validAddress(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxAddress;
}

export function parseWalkRequest(route: string | undefined, args: unknown): WalkRequest | undefined {
  // The bounded JSON door avoids traversing arbitrary objects or invoking their accessors.
  if (typeof args !== 'string' || args.length > maxArguments) return;
  let input: unknown;
  try { input = JSON.parse(args); } catch { return; }
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 2) return;
  const own = (key: string): unknown => Object.getOwnPropertyDescriptor(input, key)?.value;
  const viewId = own('viewId');
  if (route === 'summary') {
    const parts = own('of');
    if (validAddress(viewId) && Array.isArray(parts) && parts.length === 1 && parts[0] === 'activeSelections') {
      return { kind: 'summary', viewId };
    }
    return;
  }
  if (route !== 'value') return;
  const commitId = own('commitId');
  if (validAddress(viewId) && validAddress(commitId)) return { kind: 'start', address: { viewId, commitId } };
  const read = own('read');
  const offset = own('offset');
  if (typeof read === 'string' && readId.test(read) && typeof offset === 'number' &&
      Number.isInteger(offset) && offset >= 0) return { kind: 'page', read, offset };
}

const address = { type: 'string', minLength: 1, maxLength: maxAddress };
const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});

export function walkCatalogue(namespace: string, style: VizToolNameStyle) {
  const map = createToolNameMap(namespace, style, [{ name: 'whats_here' }, { name: 'selection_value' }]);
  const overview = map.encode(namespace + '.whats_here');
  const value = map.encode(namespace + '.selection_value');
  const tools: VizTool[] = [{
    name: overview,
    description: 'Read the authorized count, original sample and commit ID of one current walk selection.',
    inputSchema: object({ of: { const: ['activeSelections'] }, viewId: address }),
  }, {
    name: value,
    description: 'Page an authorized exact native walk value. Retry the same offset on the same read handle.',
    inputSchema: {
      type: 'object', oneOf: [
        object({ viewId: address, commitId: address }),
        object({ read: { type: 'string', pattern: readId.source }, offset: { type: 'integer', minimum: 0 } }),
      ],
    },
  }];
  return { tools, route: (name: string) => name === overview ? 'summary' : name === value ? 'value' : undefined };
}
