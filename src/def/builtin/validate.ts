import { type BuiltinAnalysisDecl, BUILTIN_ANALYSES, type BuiltinAnalysisName } from './names.js';
import { isObject } from '../record.js';
import { SPECS, type BuiltinSpec } from './spec.js';
import { optionNamesOf, holds, mustBe, DEEP } from './options.js';

/** Thrown when a builtin record is malformed. Carries every problem at once. */
export class BuiltinAnalysisError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`invalid builtin analysis: ${problems.join('; ')}`);
    this.name = 'BuiltinAnalysisError';
    this.problems = problems;
  }
}

/**
 * True when a slot is a builtin RECORD rather than a def or a module: it
 * carries a `builtin` name and no `build` function. The def door and the
 * registry both route on this one predicate, so the shape that validates is
 * the shape that gets constructed.
 */
export function isBuiltinRecord(slot: unknown): slot is BuiltinAnalysisDecl {
  return isObject(slot) && typeof slot.build !== 'function' && typeof slot.builtin === 'string';
}

/**
 * Judge a builtin record. Total over `unknown` (it is a firewall, not a
 * convenience): collects every problem, never throws, never constructs.
 */
export function validateBuiltinAnalysis(decl: unknown, where: string, problems: string[]): void {
  if (!isObject(decl)) {
    problems.push(`${where} must be an object { builtin, … }`);
    return;
  }
  const name = decl['builtin'];
  if (typeof name !== 'string') {
    problems.push(`${where}.builtin must name a builtin analysis — one of ${BUILTIN_ANALYSES.join(' | ')}`);
    return;
  }
  const spec = SPECS[name as BuiltinAnalysisName] as BuiltinSpec | undefined;
  if (spec === undefined) {
    problems.push(`${where}.builtin "${name}" is not a builtin analysis — one of ${BUILTIN_ANALYSES.join(' | ')}`);
    return;
  }
  for (const key of Object.keys(decl)) {
    if (key !== 'builtin' && !(key in spec.required) && !(key in spec.optional)) {
      problems.push(`${where}.${key} is not an option of the "${name}" analysis — it takes ${optionNamesOf(spec)}`);
    }
  }
  for (const [key, type] of Object.entries(spec.required)) {
    if (!holds(decl[key], type)) problems.push(`${where}.${key} ${mustBe(type)} (the "${name}" analysis needs it)`);
    else DEEP[type]?.(decl[key], `${where}.${key}`, problems);
  }
  for (const [key, type] of Object.entries(spec.optional)) {
    if (decl[key] === undefined) continue;
    if (!holds(decl[key], type)) problems.push(`${where}.${key}, if present, ${mustBe(type)}`);
    else DEEP[type]?.(decl[key], `${where}.${key}`, problems);
  }
  spec.judge?.(decl, where, problems);
}
