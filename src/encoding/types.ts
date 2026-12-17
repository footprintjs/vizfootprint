/**
 * The encoding plane's vocabulary (layer 4, second plane): which column may
 * sit on which visual channel, stated as DATA a def carries and one validator
 * reads. Nothing here executes; the shapes are inert (R12) and every refusal
 * they produce is a sentence.
 *
 * Three kinds of statement:
 *   - a CHANNEL REQUIREMENT — what a chart kind's channel accepts (a type, a
 *     scale, a role); the library ships one set per built-in chart kind and a
 *     def may add or override per kind;
 *   - a BUSINESS RULE — a fact about the customer's columns no chart kind can
 *     know (`ytd` and `cases` never share a chart; `value` only with `entity`);
 *   - a POLICY — what happens to an act that breaks a rule (refuse, or coerce
 *     through a named adapter) and how wide `never-together` reaches.
 */
import type { ColumnBetter, ColumnFacet, ColumnMeaning, ColumnOrigin, ColumnRole, ColumnScale, ColumnType } from '../data/types.js';

// ── Channel classes ──────────────────────────────────────────────────────────

/**
 * A channel CLASS names several channels at once so a rule can say "never on
 * a magnitude" without listing x, y, size, r, radius and theta by hand.
 */
export type ChannelClass = 'magnitude' | 'category';

/**
 * The visual channels that carry a MAGNITUDE — position along an axis, size,
 * radius, angle. A declared absence column may never bind to one of these:
 * "unavailable" on an axis renders as a low number and tells the reader the
 * wrong thing with a straight face. One list, read by every door.
 */
export const MAGNITUDE_CHANNELS: ReadonlySet<string> = /* @__PURE__ */ new Set([
  'x',
  'y',
  'size',
  'r',
  'radius',
  'theta',
  // WHY the four network endpoints belong here: `bringOver` writes them as
  // coordinates in the SAME space as x and y, and a node-link draws them on
  // one shared pair of scales. A class that named x but not `sourceX` would
  // let the absence law — and every def's own `class: 'magnitude'` rule —
  // refuse a column as a node position and accept it as an edge endpoint,
  // which is the same pixel.
  'sourceX',
  'sourceY',
  'targetX',
  'targetY',
]);

/** The channels that carry a CATEGORY — a hue, a shape, a panel, a row of a table. */
export const CATEGORY_CHANNELS: ReadonlySet<string> = /* @__PURE__ */ new Set(['color', 'shape', 'category', 'detail', 'facet', 'column', 'row', 'region']);

/**
 * THE CHANNELS THAT ARE AN AXIS — the two a plot has edges for, and so the two
 * a GUIDE can be drawn across (`ChannelResolution.zeroGuide`, `./frame.ts`).
 *
 * A strict subset of {@link MAGNITUDE_CHANNELS}: `size`, `r`, `radius` and
 * `theta` carry a magnitude but are read off the MARK rather than off an edge,
 * so there is no line to draw across a plot for them and nothing a zero guide
 * could mean. The four network endpoints are magnitudes on one spatial
 * substrate and draw no axis at all.
 *
 * NOT a fifth {@link ChannelClass}: a class is the vocabulary a DEF may name in
 * its own rules (`class: 'magnitude'`), and this is a fact the frame's laws read
 * about the channels themselves. Adding it there would put a word in a def's
 * rule language for a question no rule asks.
 */
export const POSITIONAL_CHANNELS: ReadonlySet<string> = /* @__PURE__ */ new Set(['x', 'y']);

export const CHANNEL_CLASSES: Readonly<Record<ChannelClass, ReadonlySet<string>>> = /* @__PURE__ */ Object.freeze({
  magnitude: MAGNITUDE_CHANNELS,
  category: CATEGORY_CHANNELS,
});

// ── Channel requirements ─────────────────────────────────────────────────────

/**
 * What one channel of one chart kind accepts. Every listed constraint must
 * hold; an absent constraint is "anything". A column whose facet cannot prove
 * a constraint (type `unknown`, no declared role) is NOT refused by that
 * constraint — the validator refuses on evidence, never on ignorance.
 */
export interface ChannelRequirement {
  readonly channel: string;
  /** Column types the channel accepts. */
  readonly accepts?: readonly ColumnType[];
  /** The scale the channel needs (a bar's x is discrete; a heatmap's x and y are discrete). A line's x fixes none — its scale follows the column (`requirements.ts`). */
  readonly scale?: ColumnScale;
  /** Roles the channel accepts (only checked when the column DECLARED a role). */
  readonly roles?: readonly ColumnRole[];
  /** Roles the channel refuses (only checked when the column declared a role). */
  readonly notRoles?: readonly ColumnRole[];
  /**
   * True when the chart kind DRAWS without this channel bound — a line draws
   * without its colour, and a heatmap does not. Absent means the channel is
   * one the kind needs.
   *
   * ONE reader today, named so nobody has to discover it: `channelsOf`, on
   * behalf of `proposeCharts`, which will not propose a chart missing a
   * channel the kind needs. **The validator does not read it** — a requirement
   * judges a binding that EXISTS, and an unbound channel is not a binding — so
   * this is advisory rather than enforced. Making the build door refuse a
   * declared view that leaves a required channel unbound would give it a
   * second reader and make it enforced; that is queued in ./README.md, not
   * done, because it may refuse definitions that build today.
   */
  readonly optional?: boolean;
  /** A sentence template overriding the built-in one. Slots: {column} {channel} {view} {type} {scale} {role} {chart}. */
  readonly sentence?: string;
}

/** chartKind → its channel requirements. */
export type ChannelRequirements = Readonly<Record<string, readonly ChannelRequirement[]>>;

// ── Business rules ───────────────────────────────────────────────────────────

/** How far a two-column rule reaches: one chart, or every chart on the page. */
export type RuleScope = 'view' | 'dashboard';

/** `column` never binds to `channels` (or to every channel of `class`). Names a column OR a role, never both. */
export interface NeverOnRule {
  readonly rule: 'never-on';
  readonly id?: string;
  readonly column?: string;
  readonly role?: ColumnRole;
  readonly channels?: readonly string[];
  readonly class?: ChannelClass;
  /** Slots: {column} {channel} {view} {role} {chart}. */
  readonly sentence?: string;
}

/** The two columns never appear together — on one chart (`view`) or anywhere on the page (`dashboard`, the default). */
export interface NeverTogetherRule {
  readonly rule: 'never-together';
  readonly id?: string;
  readonly columns: readonly [string, string];
  readonly scope?: RuleScope;
  /** Slots: {column} {other} {view} {chart}. */
  readonly sentence?: string;
}

/** `column` may be bound only while `companion` is also bound, within `scope` (default `view`). */
export interface OnlyWithRule {
  readonly rule: 'only-with';
  readonly id?: string;
  readonly column: string;
  readonly companion: string;
  readonly scope?: RuleScope;
  /** Slots: {column} {companion} {view} {chart}. */
  readonly sentence?: string;
}

export type BusinessRule = NeverOnRule | NeverTogetherRule | OnlyWithRule;

export const RULE_KINDS: readonly BusinessRule['rule'][] = ['never-on', 'never-together', 'only-with'];
export const RULE_SCOPES: readonly RuleScope[] = ['view', 'dashboard'];

// ── Policy ───────────────────────────────────────────────────────────────────

/** The data half of the policy — what a def may state. The ports (explainer, coercers, recommender) are passed at build. */
export interface EncodingPolicy {
  /** `refuse` (the default) or the NAME of a coercer passed at build. */
  readonly onInvalid?: 'refuse' | string;
  /** The default scope for rules that leave theirs unstated. Default `dashboard`. */
  readonly ruleScope?: RuleScope;
}

/** The whole rule set a def carries under `encodingRules` — inert data. */
export interface EncodingRules extends EncodingPolicy {
  /** Per chart kind: added to (or, per channel, overriding) the built-in requirements. */
  readonly channels?: ChannelRequirements;
  readonly rules?: readonly BusinessRule[];
}

// ── Problems ─────────────────────────────────────────────────────────────────

/** Where a problem was found and what it refuses (or what was coerced instead). */
export interface EncodingProblem {
  /** The rule that fired: `channel:<chart>.<channel>` for a requirement, the rule's `id` or `<kind>#<index>` for a business rule. */
  readonly rule: string;
  readonly viewId: string;
  readonly channel: string;
  readonly field: string;
  /** The template sentence — ALWAYS present, whatever explainer runs. */
  readonly sentence: string;
  /** Prose an explainer port added on top of the template, when one was passed at build. */
  readonly explained?: string;
  /** `refused` under the refuse policy; `coerced` when a coercer took the binding instead. */
  readonly severity: 'refused' | 'coerced';
  /** For a coercion: the facet the coercer produced. */
  readonly coercedTo?: ColumnFacet;
}

// ── Ports (passed at build, never on the def) ────────────────────────────────

/** Turns a column that does not fit a channel into one that does — or declines with null. */
export interface Coercer {
  readonly name: string;
  coerce(facet: ColumnFacet, requirement: ChannelRequirement): ColumnFacet | null;
}

/** Adds prose to a problem. The template sentence stays on the problem regardless. */
export interface Explainer {
  explain(problem: EncodingProblem): string;
}

/** One column's fitness for one channel, as the picker and the agent read it. */
export interface Fit {
  readonly field: string;
  readonly ok: boolean;
  /** The sentence when `ok` is false. */
  readonly because?: string;
  /**
   * Why this column is offered WHERE it is — the ranking policy's sentence,
   * present only when a recommender ranked it. Its twin `because` is the
   * refusal; a fit never carries both, because a recommender never sees a
   * refused column. A rank without a reason is an opinion wearing a number.
   */
  readonly reason?: string;
}

/**
 * Where a channel is being ranked: the chart kind, and what that kind's
 * channel needs (the requirement in force, `requirementFor`). A ranking rule
 * reads it to tell a category channel (one whose requirement is
 * `scale: 'discrete'`) from a channel that takes anything.
 */
export interface RankContext {
  readonly chartKind: string;
  readonly requirement?: ChannelRequirement;
  /**
   * The `origin`s declared by the columns that FIT this channel and could be
   * drawn there (not empty, not a declared note), each once — present only
   * when at least one is declared. A rule about a PAIR of columns reads it to
   * know the partner exists before it moves a column toward it or names it
   * (`./recommend.ts` · the observed-against-predicted rules). `fitsFor` fills
   * it, from the same fits it ranks.
   */
  readonly origins?: readonly ColumnOrigin[];
}

/** Ranks the columns that FIT a channel (soft preferences). Never sees the refused ones. */
export interface Recommender {
  rank(channel: string, fits: readonly Fit[], facets: readonly ColumnFacet[], context?: RankContext): readonly Fit[];
}

export interface EncodingPorts {
  readonly explainer?: Explainer;
  readonly coercers?: readonly Coercer[];
  readonly recommender?: Recommender;
}

// ── The view surface the validator reads (structurally equal to the def's ViewEncodingDecl) ──

export interface EncodingSurface {
  readonly viewId: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  readonly initial?: Readonly<Record<string, string>>;
}

/** channel → field, one view's current bindings. */
export type Bindings = Readonly<Record<string, string>>;

// ── What a def may state about one column (`DataSourceDef.columns[field]`) ──

/**
 * The DEF's half of the one column vocabulary ({@link ColumnMeaning}): a role,
 * a scale, a label, a unit — plus a type it may omit.
 *
 * Its twin is `OutputColumn` (`../analysis/types.ts`), which an ACT says about
 * a column it lands. The two are the same words by construction rather
 * than by agreement, and they differ only in `type` for the reason
 * {@link ColumnMeaning} gives.
 */
export interface ColumnDecl extends ColumnMeaning {
  /** What the column IS, when the provider's inferred type is not the truth (an ISO-string column that is a date). */
  readonly type?: ColumnType;
}

/**
 * The words of the one column vocabulary, as a VALUE — typed
 * `keyof ColumnMeaning` so a word added to the interface and not to this list
 * does not compile. Read by both shape judges (`./shape.ts`): the def's, which
 * allows these plus `type`, and the ACT's, which allows the same five and asks
 * whether the act said any of these four at all.
 */
export const COLUMN_MEANING_KEYS: readonly (keyof ColumnMeaning)[] = ['role', 'scale', 'label', 'unit', 'better', 'origin', 'group'];

export const COLUMN_ROLES: readonly ColumnRole[] = ['identifier', 'dimension', 'measure', 'absence', 'note'];
/** The two directions a column may declare as better ({@link ColumnMeaning.better}). */
export const COLUMN_BETTER: readonly ColumnBetter[] = ['lower', 'higher'];
/** Where a column's values may be declared to come from ({@link ColumnMeaning.origin}). */
export const COLUMN_ORIGINS: readonly ColumnOrigin[] = ['measured', 'predicted', 'derived'];
export const COLUMN_SCALES: readonly ColumnScale[] = ['discrete', 'continuous'];
