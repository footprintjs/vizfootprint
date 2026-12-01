import { SURFACE_PARTS } from '../surfaceParts.js';
import { utf8 } from './wire.js';

interface Omission {
  readonly part: string;
  readonly reason: 'not-asked' | 'unchanged-since' | 'over-budget';
  readonly bytes?: number;
}

interface PartChoice {
  readonly part: string;
  readonly value: unknown;
  readonly keptBytes: number;
  readonly omission: Omission;
  readonly omittedBytes: number;
}

const priority = new Map(SURFACE_PARTS.map((row, index) => [row.part, index]));
const rank = (part: string) => priority.get(part) ?? priority.size;
const omissionOrder = (left: Omission, right: Omission) => rank(left.part) - rank(right.part);

// A member follows an existing envelope field. Each omission row is charged
// its comma, including a provisional first comma refunded by ARRAY_WRAPPER.
const ARRAY_WRAPPER = utf8(',"omitted":[]') - 1;
const rowBytes = (row: Omission) => 1 + utf8(JSON.stringify(row));

function partChoice([part, value]: [string, unknown]): PartChoice {
  const valueLength = utf8(JSON.stringify(value));
  const omission = { part, reason: 'over-budget' as const, bytes: valueLength };
  return {
    part, value,
    keptBytes: 2 + utf8(JSON.stringify(part)) + valueLength,
    omission, omittedBytes: rowBytes(omission),
  };
}

interface Suffix {
  readonly any: number;
  readonly requireOmission: number;
}

function minimumSuffix(choices: readonly PartChoice[]): Suffix[] {
  const suffix: Suffix[] = new Array(choices.length + 1);
  suffix[choices.length] = { any: 0, requireOmission: Infinity };
  for (let i = choices.length - 1; i >= 0; i--) {
    const choice = choices[i]!;
    const rest = suffix[i + 1]!;
    const skip = choice.omittedBytes + rest.any;
    suffix[i] = {
      any: Math.min(skip, choice.keptBytes + rest.any),
      requireOmission: Math.min(skip, choice.keptBytes + rest.requireOmission),
    };
  }
  return suffix;
}

/** Select whole authorized members in table order while preserving a legal suffix. */
export function packPartial(envelope: Record<string, unknown>, parts: Record<string, unknown>,
  required: readonly Omission[], maxBytes: number, explicitSubset: boolean): Record<string, unknown> | undefined {
  const shell = utf8(JSON.stringify(envelope));
  if (shell > maxBytes) return undefined;
  const choices = Object.entries(parts).sort(([left], [right]) => rank(left) - rank(right)).map(partChoice);
  if (explicitSubset && required.length === 0 && shell + choices.reduce((sum, part) => sum + part.keptBytes, 0) <= maxBytes) {
    return { ...envelope, ...Object.fromEntries(choices.map(choice => [choice.part, choice.value])) };
  }

  const suffix = minimumSuffix(choices);
  const carried: [string, unknown][] = [];
  const omitted = [...required];
  let charged = shell + ARRAY_WRAPPER + required.reduce((sum, row) => sum + rowBytes(row), 0);
  let requiresOmission = omitted.length === 0;
  if (charged + (requiresOmission ? suffix[0]!.requireOmission : suffix[0]!.any) > maxBytes) return undefined;
  for (const [index, choice] of choices.entries()) {
    const rest = suffix[index + 1]!;
    const restBytes = requiresOmission ? rest.requireOmission : rest.any;
    if (charged + choice.keptBytes + restBytes <= maxBytes) {
      charged += choice.keptBytes;
      carried.push([choice.part, choice.value]);
    } else {
      charged += choice.omittedBytes;
      requiresOmission = false;
      omitted.push(choice.omission);
    }
  }
  return { ...envelope, ...Object.fromEntries(carried), omitted: omitted.sort(omissionOrder) };
}
