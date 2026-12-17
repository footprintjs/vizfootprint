// ── The dispatch verb vocabulary (SPEC §9; Q6 — the 7-verb set was INCOMPLETE:
// changing a view's visual encoding is a state-changing transition too, not an
// optional-interaction affordance — docs/RESEARCH_STATE.md Q6/D-note). ────────

/** The ten semantic verbs the agent drives every interaction through (R4) — `link` edits the link graph, `describe` a view's words (layer 4). */
export type DispatchVerb =
  | 'select'
  | 'filter'
  | 'annotate'
  | 'navigate'
  | 'analyze'
  | 'fork'
  | 'bookmark'
  | 'reencode'
  | 'link'
  | 'describe';

/** The ten verbs, frozen (used for validation + tool-schema enumeration). `link` (layer 4) edits the graph, not a data view. */
export const DISPATCH_VERBS: readonly DispatchVerb[] = [
  'select',
  'filter',
  'annotate',
  'navigate',
  'analyze',
  'fork',
  'bookmark',
  'reencode',
  'link',
  'describe',
] as const;

/**
 * Dual intent (D13 / R11): a verb is either **mandatory-analytical** (must be
 * honored or a gap is filed) or **optional-interaction** (best-effort UI
 * affordance). Per SPEC §7 the defaults are: `analyze` mandatory-analytical;
 * `annotate`/`navigate` optional-interaction; the state-changing analytical
 * verbs (`select`/`filter`/`fork`/`bookmark`) mandatory-analytical.
 */
export type IntentClass = 'mandatory-analytical' | 'optional-interaction';

export interface IntentDecl {
  readonly verb: DispatchVerb;
  readonly intent: IntentClass;
}

/** The default dual-intent tagging (SPEC §7). Overridable per verb via `def.agent.intents`. */
export const DEFAULT_INTENTS: Readonly<Record<DispatchVerb, IntentClass>> = {
  select: 'mandatory-analytical',
  filter: 'mandatory-analytical',
  analyze: 'mandatory-analytical',
  fork: 'mandatory-analytical',
  bookmark: 'mandatory-analytical',
  // reencode changes what a view SHOWS, not just what it highlights — a
  // state-changing transition (the orchestrator ruling), same class as
  // select/filter/fork/bookmark: must be honored or filed as a typed gap.
  reencode: 'mandatory-analytical',
  // link changes what FILTERS what — the graph itself — so it is state-changing like reencode.
  link: 'mandatory-analytical',
  // describe changes what a view SAYS — the same class as reencode changing what it shows (never the inert annotate).
  describe: 'mandatory-analytical',
  annotate: 'optional-interaction',
  navigate: 'optional-interaction',
};
