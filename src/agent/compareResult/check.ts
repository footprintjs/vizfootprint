import type { CompareResult } from '../../session/index.js';
import type { VizPortRefusal } from '../port.js';
import { compareOutputSchema, markedJson, type Shape } from './schema.js';
import { pointerList, POINTER_LIMIT } from './pointers.js';

export type VizCompareToolResult = CompareResult | Extract<VizPortRefusal, { reason: 'PAYLOAD_INVALID' }>;

export interface VizResultLimits {
  readonly maxBytes?: number;
  readonly maxString?: number;
}

export type VizResultCheck =
  | { readonly ok: true; readonly value: VizCompareToolResult; readonly personText: readonly string[] }
  | { readonly ok: false; readonly problems: readonly string[] };

const INVALID = Symbol('RESULT_INVALID');
const VALUE_LIMIT = Symbol('RESULT_LIMIT');
const encoder = new TextEncoder();
const MAX_DEPTH = 64;
const MAX_NODES = 8_192;

function dataAt(value: object, key: PropertyKey): unknown {
  const entry = Object.getOwnPropertyDescriptor(value, key);
  if (!entry?.enumerable || !('value' in entry)) throw INVALID;
  return entry.value;
}

function allows(shape: Shape, kind: string): boolean {
  if (shape.$ref !== undefined) return true;
  if (shape.type === undefined) return shape.const !== undefined && typeof shape.const === kind;
  return typeof shape.type === 'string' ? shape.type === kind : shape.type.some((type) => type === kind);
}

/** Only the shallow required keys and literal tags select a closed object branch. */
function selectObject(shape: Shape, value: object, keys: readonly PropertyKey[]): Shape {
  if (shape.oneOf === undefined) return shape;
  const matches = shape.oneOf.filter((arm) => {
    const props = arm.properties!;
    return keys.every((key) => Object.hasOwn(props, key)) &&
      arm.required!.every((key) => Object.hasOwn(value, key)) &&
      Object.entries(props).every(([key, child]) => child.const === undefined || dataAt(value, key) === child.const);
  });
  if (matches.length !== 1) throw INVALID;
  return matches[0]!;
}

function includesTuple(items: Shape | readonly Shape[] | undefined): items is readonly Shape[] {
  return Array.isArray(items);
}

function copyChecked(value: unknown, maxBytes: number, maxString: number) {
  const pointers = pointerList();
  const ancestors = new Set<object>();
  let remaining = maxBytes;
  let nodes = 0;

  function spend(bytes: number): void {
    remaining -= bytes;
    if (remaining < 0) throw VALUE_LIMIT;
  }

  function spendString(value: string): void {
    if (value.length > maxString || value.length + 2 > remaining ||
        encoder.encode(value).byteLength > maxString) throw VALUE_LIMIT;
    spend(encoder.encode(JSON.stringify(value)).byteLength);
  }

  function atChild(shape: Shape, container: object, key: string, depth: number): unknown {
    return pointers.at(key, () => visit(shape, dataAt(container, key), depth + 1));
  }

  function visitArray(shape: Shape, value: unknown[], depth: number): unknown[] {
    if (!allows(shape, 'array') || Object.getPrototypeOf(value) !== Array.prototype) throw INVALID;
    const length = Object.getOwnPropertyDescriptor(value, 'length')!.value as number;
    if (length > MAX_NODES - nodes || length > remaining) throw VALUE_LIMIT;
    if (length < (shape.minItems ?? 0) || length > (shape.maxItems ?? length) ||
        Reflect.ownKeys(value).length !== length + 1) throw INVALID;
    const output: unknown[] = [];
    const items = shape.items;
    for (let i = 0; i < length; i++) {
      if (i > 0) spend(1);
      const child = shape.$ref !== undefined ? markedJson : includesTuple(items) ? items[i] : items;
      /* v8 ignore next -- Every array arm has an item schema or an exact-length tuple. */
      if (child === undefined) throw INVALID;
      output.push(atChild(child, value, String(i), depth));
    }
    return output;
  }

  function visitObject(shape: Shape, value: object, depth: number): object {
    const proto: unknown = Object.getPrototypeOf(value);
    if (!allows(shape, 'object') || (proto !== Object.prototype && proto !== null)) throw INVALID;
    const keys = Reflect.ownKeys(value);
    if (keys.length > MAX_NODES - nodes || keys.length > remaining) throw VALUE_LIMIT;
    const branch = selectObject(shape, value, keys);
    if (branch.required?.some((key) => !Object.hasOwn(value, key))) throw INVALID;
    const output = {};
    for (const [index, key] of keys.entries()) {
      if (typeof key !== 'string') throw INVALID;
      const child = branch.properties && Object.hasOwn(branch.properties, key)
        ? branch.properties[key]
        : branch.$ref !== undefined ? markedJson : branch.additionalProperties;
      if (!child) throw INVALID;
      if (index > 0) spend(1);
      spendString(key);
      spend(1);
      const member = atChild(child, value, key, depth);
      Object.defineProperty(output, key, { value: member, enumerable: true, writable: true, configurable: true });
    }
    return output;
  }

  function visit(shape: Shape, value: unknown, depth: number): unknown {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) throw VALUE_LIMIT;
    if (shape.const !== undefined && value !== shape.const) throw INVALID;
    if (value === null && allows(shape, 'null')) spend(4);
    else if (typeof value === 'boolean' && allows(shape, 'boolean')) spend(value ? 4 : 5);
    else if (typeof value === 'string' && allows(shape, 'string')) {
      if (shape.enum !== undefined && !shape.enum.includes(value)) throw INVALID;
      spendString(value);
      if (shape['x-vizfootprint-text'] !== undefined) pointers.mark();
    } else if (typeof value === 'number' && Number.isFinite(value) &&
        (allows(shape, 'number') || (allows(shape, 'integer') && Number.isInteger(value)))) {
      if (shape.minimum !== undefined && value < shape.minimum) throw INVALID;
      spend(JSON.stringify(value).length);
      // JSON writes either signed zero as 0. Give the structured reply that same value.
      return value === 0 ? 0 : value;
    } else if (value !== null && typeof value === 'object') {
      if (ancestors.has(value)) throw INVALID;
      ancestors.add(value);
      spend(2);
      const output = Array.isArray(value) ? visitArray(shape, value, depth) : visitObject(shape, value, depth);
      ancestors.delete(value);
      return output;
    } else throw INVALID;
    return value;
  }

  const output = visit(compareOutputSchema, value, 0) as VizCompareToolResult;
  return { ok: true as const, value: output, personText: Object.freeze(pointers.values) };
}

/** Validate a detached compare result with RFC 6901 paths for runtime text. */
export function checkVizResult(tool: string, value: unknown, limits?: VizResultLimits): VizResultCheck {
  if (tool !== 'compare') return { ok: false, problems: ['UNSUPPORTED_TOOL'] };
  try {
    const bytes = limits?.maxBytes;
    const string = limits?.maxString;
    const maxBytes = bytes === undefined ? 65_536 : bytes;
    const maxString = string === undefined ? 8_192 : string;
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || !Number.isSafeInteger(maxString) || maxString <= 0) {
      return { ok: false, problems: ['INVALID_LIMITS'] };
    }
    return copyChecked(value, maxBytes, maxString);
  } catch (problem) {
    return {
      ok: false,
      problems: [problem === POINTER_LIMIT ? 'PERSON_TEXT_LIMIT' : problem === VALUE_LIMIT ? 'RESULT_LIMIT' : 'RESULT_INVALID'],
    };
  }
}
