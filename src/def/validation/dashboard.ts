import { type HostDeclarations, sealHostLocators } from '../hostLocator/admission.js';
import { isObject } from '../record.js';
import { validateData } from './data.js';
import { validateActors } from './actors.js';
import { validateGraph } from './links.js';
import { validateEncodings } from './encodings.js';
import { validatePolicy } from './policy.js';
import { type DashboardDef, type DispatchVerb, DISPATCH_VERBS } from '../types.js';

/** The exhaustive set of top-level keys a def may carry. Anything else is rejected (R12). */
const DEF_KEYS = new Set([
  'meta',
  'config',
  'data',
  'params',
  'plotDefaults',
  'views',
  'actors',
  'analyses',
  'capabilities',
  'encodings',
  'fdr',
  'agent',
  'defaultTable',
  'grains',
  'links',
  'linkDefault',
  'relations',
  'encodingRules',
  'prose',
  'resources',
  'pictures',
]);

/**
 * Validate a def's declarative shape. Returns the (possibly empty) list of
 * problems — the caller (`buildDashboard`) throws {@link DashboardDefError} when
 * it is non-empty.
 */
export function validateDashboardDef(def: unknown): string[] {
  return collectProblems(def);
}

/** Internal builder entry. Standalone validation leaves the supplied definition writable. */
export function validateForBuild(def: unknown): string[] {
  const admitted: HostDeclarations = [];
  const problems = collectProblems(def, admitted);
  if (problems.length === 0) sealHostLocators(admitted, problems);
  return problems;
}

function collectProblems(def: unknown, admitted?: HostDeclarations): string[] {
  const problems: string[] = [];
  if (!isObject(def)) return ['def must be a plain object'];

  for (const key of Object.keys(def)) {
    if (!DEF_KEYS.has(key)) problems.push(`unknown key "${key}"`);
  }

  validateData(def, problems, admitted);
  validateActors(def, problems);

  // The table a LAYERLESS view's columns are declared under — the def's `defaultTable`, or its first table. ONE
  // expression, read by the link graph's reach law below, by the frame's laws, and by the build door, so no two
  // of them can resolve it apart.
  const defaultTableName = isObject(def.data) ? (typeof def.defaultTable === 'string' ? def.defaultTable : Object.keys(def.data)[0]) : undefined;

  validateGraph(def, problems, defaultTableName);
  validateEncodings(def, problems, defaultTableName);
  validatePolicy(def, problems);

  return problems;
}

/** What the parse door answers: a typed def, or the sentences that refuse it. */
export type ParsedDashboardDef =
  | { readonly ok: true; readonly def: DashboardDef }
  | { readonly ok: false; readonly problems: readonly string[] };

/**
 * `parseDashboardDef(value)` — the door that NARROWS. `validateDashboardDef`
 * already does the judging and returns the sentences, but it hands back a
 * `string[]` and leaves the caller holding an `unknown`; a caller that parsed
 * JSON then had to assert the type by hand, which is exactly the moment the
 * firewall stops meaning anything.
 *
 * This is that same judgement with the narrowing attached — it calls the
 * validator, it never restates it, so the two can never disagree.
 * `buildDashboard(JSON.parse(text))` remains the direct path; this is for a
 * caller that wants to HOLD a typed definition before building one (an
 * authoring wizard checking a draft, a server validating a posted def).
 */
export function parseDashboardDef(value: unknown): ParsedDashboardDef {
  const problems = validateDashboardDef(value);
  return problems.length === 0 ? { ok: true, def: value as DashboardDef } : { ok: false, problems };
}

/** The verbs, exported for tool-surface enumeration. */
export function dispatchVerbs(): readonly DispatchVerb[] {
  return DISPATCH_VERBS;
}
