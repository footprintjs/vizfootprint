import type {
  AnalysisDef,
  AnalysisOutput,
  AnalysisModule,
  AnalysisKind,
  RunAnalysisOptions,
  AnalysisRunResult,
} from '../../analysis/index.js';
import type { BuiltinAnalysisDecl } from '../builtinAnalyses.js';
import type { DataSourceDef } from './table.js';
import type { ActorMeta } from '../../selection/index.js';
import type { CapabilityDecl, FdrDecl, AgentDecl } from './capability.js';
import type { ViewEncodingDecl } from './encoding.js';
import type { GrainDecl, RelationDecl } from './relations.js';
import type { LinkDecl, LinkDefault } from '../../links/types.js';
import type { EncodingRules } from '../../encoding/types.js';
import type { ProseDecl } from '../../prose/types.js';
import type { ResourceDecl } from '../../source/types.js';
import type { PictureDecl } from '../pictures.js';
import type { Row } from '../../data/index.js';

/**
 * A declared analysis in a def is one of THREE forms, discriminated on shape,
 * never guessed at:
 *
 *   - a `run` function  ⇒ an already-built {@link AnalysisModule} (e.g. the L3
 *     built-ins `clusteringAnalysis(...)`), validated at its own construction;
 *   - a `build` function ⇒ a raw {@link AnalysisDef}, promoted via
 *     `defineAnalysis` at build time and re-firewalled by `validateAnalysisDef`;
 *   - a `builtin` name  ⇒ a {@link BuiltinAnalysisDecl} — the factory's own
 *     options AS DATA (`{ builtin: 'groupBy', by: 'disease', measure: 'cases' }`),
 *     resolved to the factory at registration.
 *
 * Anything else is refused in a sentence. SPEC §7's
 * `analyses?: Record<id, AnalysisDef>` is widened to accept all three (flagged
 * §7 refinement).
 *
 * The third form is what makes a def SERIALISABLE: every other key of a
 * `DashboardDef` is already data, so a definition whose analyses are all
 * builtin records — and which declares no `fdr.gamma` — survives
 * `JSON.parse(JSON.stringify(def))` intact, and can be authored by something
 * that cannot write TypeScript. See src/def/README.md.
 */
export type AnalysisSlot =
  | AnalysisDef<unknown, AnalysisOutput>
  | AnalysisModule<any, AnalysisOutput> // eslint-disable-line @typescript-eslint/no-explicit-any -- heterogeneous registry; input variance erased at the boundary
  | BuiltinAnalysisDecl;

/**
 * The declarative dashboard definition — a Mosaic-spec superset (see file
 * header). Offline, no API key; validated by `buildDashboard` (R12).
 */
export interface DashboardDef {
  // ── inherited Mosaic-spec top-level keys (opaque pass-through) ──
  readonly meta?: unknown;
  readonly config?: unknown;
  readonly data: Record<string, DataSourceDef>;
  readonly params?: unknown;
  readonly plotDefaults?: unknown;
  /** The vconcat/hconcat/plot tree (VL encodings). Opaque to vizfootprint. */
  readonly views?: unknown;
  // ── vizfootprint additions ──
  /** Who drives each view (the L2 registry seed). The declared view identities. */
  readonly actors: Record<string, ActorMeta>;
  /** Declared analyses (kind:'test' arms L4; kind:'transform' is FDR-exempt). */
  readonly analyses?: Record<string, AnalysisSlot>;
  /** R14 honest capability envelope, per view. */
  readonly capabilities?: readonly CapabilityDecl[];
  /** Per-view visual-encoding declarations (R14; the `reencode` verb's validation + fold seed). */
  readonly encodings?: readonly ViewEncodingDecl[];
  /** Online-FDR defaults (L4). Absent = LORD++ at alpha 0.05. */
  readonly fdr?: FdrDecl;
  /** Dual-intent tagging overrides for dispatch verbs (R4/R11). */
  readonly agent?: AgentDecl;
  /** The default table `select`/`filter`/`analyze` operate over. Default: the first `data` key. */
  readonly defaultTable?: string;
  /** Layer 4: the GRAIN at each ADDRESS — the group keys the marks there stand for (`[]` = one mark per row), declared where the marks are (a view's id, or a layer's address); an edge that crosses grains must state its `fold`. */
  readonly grains?: readonly GrainDecl[];
  /** Layer 4: the declared LINKS between views — what one view's emission does to another (see src/links/README.md). */
  readonly links?: readonly LinkDecl[];
  /** The rule the link graph starts from: `crossfilter` (every view filters every other, self excluded — the default) or `none`. */
  readonly linkDefault?: LinkDefault;
  /**
   * The RELATIONS between tables: a column of one table points at the declared
   * `key` of another (see {@link RelationDecl} and src/def/README.md,
   * "Relations"). Data on the map — the overview echoes them; a session acts
   * on them in three places: an analysis reads across one (law 6), a
   * `neighbourhood` walks a pair (law 7), and a clause TRAVELS one to a view
   * whose table lacks its column (`../../session/README.md`, "A clause travels
   * a relation").
   */
  readonly relations?: readonly RelationDecl[];
  /** The encoding plane's rule set as data: channel requirements per chart kind, business rules, and the policy (see src/encoding/README.md). */
  readonly encodingRules?: EncodingRules;
  /** The chart text layer: a view's words — title, caption, alt text, how to read it — as records with an author, a level of claim and a basis (see src/prose/README.md). */
  readonly prose?: readonly ProseDecl[];
  /**
   * The RESOURCES: declared sources that are not tables — a protein structure
   * file, a map's geometry, a font — each landing as bytes with a version, and
   * never as rows (see src/source/README.md, "A resource is a declared source
   * that is not a table").
   *
   * DECLARED BESIDE THE DATA, not inside it, and for the reason that makes them
   * a separate key at all: a `data` entry is a TABLE — something with columns,
   * a row key, a grain, an absence vocabulary, a landing judged against its
   * declaration — and a structure file has none of those. One namespace per
   * question, so a resource name that is also a table name is refused at the
   * door.
   *
   * ```ts
   * resources: { structure: { format: 'text', via: 'http', at: 'https://files.rcsb.org/download/1AY7.pdb' } }
   * ```
   */
  readonly resources?: Readonly<Record<string, ResourceDecl>>;
  /**
   * The PICTURES: views that draw a declared resource as an image, each with a
   * required text description (`alt`) and a required credit line (`source`) —
   * see `../pictures.ts`, the one owner of their laws.
   */
  readonly pictures?: readonly PictureDecl[];
}

// ── The resolved runtime bundle `buildDashboard` produces for a session. ───────

/** A registered analysis with input variance erased at the registry boundary. */
export interface RegisteredAnalysis {
  readonly id: string;
  readonly kind: AnalysisKind;
  readonly def: AnalysisDef<unknown, AnalysisOutput>;
  /** Start loading what it cannot run without. An act waits for that before its rows are read. Nothing comes back once it is here, and a module that was handed over has no `load`: it brought all it needs. */
  readonly load?: () => Promise<unknown> | undefined;
  run(input: readonly Row[], opts?: RunAnalysisOptions): Promise<AnalysisRunResult<AnalysisOutput>>;
  /**
   * The builtin RECORD this analysis was built from, when it was built from one
   * — and absent for the other two forms, which are code.
   *
   * It is here so an act can carry its own declaration onto the trace: a record
   * is data, so a commit can hold it and a replay can rebuild the analysis from
   * bytes alone (`../../session/README.md`, law 6). A module or a raw def cannot
   * ride, which is not a policy but a fact about functions.
   */
  readonly record?: BuiltinAnalysisDecl;
}
