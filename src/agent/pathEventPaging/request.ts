import type { VizTool } from '../port.js';
import { rowLimit } from './packing.js';

const token = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u;
type PageRequest = { after: string; max: number };

export function pathPageRequest(input: Record<string, unknown>): PageRequest | false | undefined {
  try {
    const action = Object.getOwnPropertyDescriptor(input, 'action');
    if (!action || !('value' in action)) return false;
    if (action.value !== 'events') return undefined;
    const keys = Reflect.ownKeys(input);
    if (keys.length > 3 || keys.some(key => key !== 'action' && key !== 'after' && key !== 'max')) return false;
    const after = Object.getOwnPropertyDescriptor(input, 'after')?.value;
    const count = Object.getOwnPropertyDescriptor(input, 'max');
    const max = count === undefined ? rowLimit : count.value;
    if (typeof after !== 'string' || after.length !== 36 || !token.test(after) ||
        typeof max !== 'number' || !Number.isInteger(max) || max < 1 || max > rowLimit) return false;
    return { after, max };
  } catch {
    return false;
  }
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
