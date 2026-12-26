import type { BringsAnalyses } from './brought/index.js';
import { judgeBroughtRecord } from './brought/judgeRecord.js';
import { kindsFrom, type Kinds } from './kinds/index.js';
import type { BuiltinAnalysisDecl } from './names.js';
import { isObject } from '../record.js';
import { judgeOptions } from './options.js';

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
export function judgeRecord(decl: unknown, where: string, problems: string[], kinds: Kinds): void {
  if (!isObject(decl)) {
    problems.push(`${where} must be an object { builtin, … }`);
    return;
  }
  const name = decl['builtin'];
  if (typeof name !== 'string') {
    problems.push(`${where}.builtin must name a builtin analysis — one of ${kinds.names.join(' | ')}`);
    return;
  }
  const kind = kinds.named(name);
  if (kind === undefined) {
    problems.push(`${where}.builtin "${name}" is not a builtin analysis — one of ${kinds.names.join(' | ')}`);
    return;
  }
  const brought = kinds.brought(name);
  if (brought === undefined) judgeOptions(kind, decl, where, problems);
  else judgeBroughtRecord(brought, decl, where, problems);
}

/** {@link judgeRecord} for a page: one that brings kinds of its own hands them in here too. */
export function validateBuiltinAnalysis(decl: unknown, where: string, problems: string[], { analyses }: BringsAnalyses = {}): void {
  judgeRecord(decl, where, problems, kindsFrom(analyses, problems));
}
