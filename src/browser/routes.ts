import type { VizToolResult } from '../agent/port.js';
import { ownData, plainArgs, projectRows } from './ownData.js';

export const BROWSER_REPLY_MAX_BYTES = 8192;
const list = 'list';

function isName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function point(value: unknown) {
  const viewId = ownData(value, 'viewId');
  const field = ownData(value, 'field');
  const kind = ownData(value, 'kind');
  const selection = ownData(value, 'value');
  const commitId = ownData(value, 'commitId');
  if (!isName(viewId) || !isName(field) || kind !== 'point' || !isName(commitId)) return undefined;
  if (typeof selection !== 'string' && typeof selection !== 'boolean' &&
      (typeof selection !== 'number' || !Number.isFinite(selection) || Object.is(selection, -0))) return undefined;
  return { viewId, field, kind, value: selection, commitId };
}

function overview(result: VizToolResult): VizToolResult | undefined {
  const asOf = ownData(result, 'asOf');
  if (!isName(asOf)) return undefined;
  const activeSelections = projectRows(ownData(result, 'activeSelections'), point);
  if (!activeSelections) return undefined;
  return { ok: true, activeSelections, asOf };
}

function pathList(result: VizToolResult): VizToolResult | undefined {
  const paths = projectRows(ownData(result, 'paths'), row => {
    const name = ownData(row, 'name');
    return isName(name) ? name : undefined;
  });
  if (!paths) return undefined;
  return { ok: true, paths };
}

export const routes = {
  whats_here: {
    description: 'Read settled point selections and their current offer stamp.',
    schema: () => ({ type: 'object', properties: {}, additionalProperties: false }),
    args: (input: unknown) => plainArgs(input) && Reflect.ownKeys(input).length === 0
      ? { of: ['activeSelections', 'asOf'] }
      : undefined,
    project: overview,
  },
  paths: {
    description: 'List live path names.',
    schema: () => ({
      type: 'object', properties: { action: { const: list } }, required: ['action'], additionalProperties: false,
    }),
    args: (input: unknown) => plainArgs(input) && Reflect.ownKeys(input).length === 1 &&
      ownData(input, 'action') === list ? { action: list } : undefined,
    project: pathList,
  },
};

export type VizBrowserRead = keyof typeof routes;
