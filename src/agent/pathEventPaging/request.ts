import type { Refused } from '../overviewBudget/refusal.js';
import type { VizTool } from '../port.js';
import { rowLimit } from './packing.js';

const token = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u;
const TAKES = ['action', 'after', 'max'];
export type PageRequest = { readonly after: string; readonly max: number };
/** The arguments of a page call, read only once the pager holds a grant. */
export type PageAsk = () => PageRequest | Refused;

function pageRequest(input: Record<string, unknown>): PageRequest | Refused {
  try {
    const unlisted = Reflect.ownKeys(input).filter(key => !TAKES.includes(key as string));
    if (unlisted.length > 0) return { refused: { why: 'unlisted', keys: unlisted, takes: TAKES } };
    const after = Object.getOwnPropertyDescriptor(input, 'after')?.value;
    if (typeof after !== 'string' || after.length !== 36 || !token.test(after)) return { refused: { why: 'after' } };
    const count = Object.getOwnPropertyDescriptor(input, 'max');
    const max = count === undefined ? rowLimit : count.value;
    if (typeof max !== 'number' || !Number.isInteger(max) || max < 1 || max > rowLimit) return { refused: { why: 'max', most: rowLimit } };
    return { after, max };
  } catch {
    return { refused: { why: 'arguments' } };
  }
}

/**
 * Is this call a path-event page? Only `action` is read here, because another
 * action is the ordinary tool's and needs no grant. A call with no plain
 * `action` value is the pager's to refuse. The other arguments are judged by
 * the function this returns, which the pager calls after it has read the grant.
 */
export function pathPageCall(input: Record<string, unknown>): PageAsk | undefined {
  try {
    const action = Object.getOwnPropertyDescriptor(input, 'action');
    if (!action || !('value' in action)) return () => ({ refused: { why: 'action' } });
    if (action.value !== 'events') return undefined;
  } catch {
    return () => ({ refused: { why: 'action' } });
  }
  return () => pageRequest(input);
}

export function pathEventDescriptor(tool: VizTool): VizTool {
  const schema = tool.inputSchema as { properties: { action: { enum: readonly string[] } } };
  return {
    ...tool,
    description: tool.description + ' Read a bounded page of native path events with action=events and the issued continuation.',
    inputSchema: {
      ...schema,
      properties: {
        ...schema.properties,
        action: { ...schema.properties.action, enum: [...schema.properties.action.enum, 'events'] },
        after: { type: 'string', minLength: 36, maxLength: 36 },
        max: { type: 'integer', minimum: 1, maximum: rowLimit },
      },
    },
  };
}
