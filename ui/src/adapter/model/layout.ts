import type { Actor } from 'vizfootprint/cause';
import { cellOrderFromLayoutValue } from '../../layout/arrangement.js';

/** The three user-pickable cockpit arrangements — plain names, v1. */
export type LayoutPreset = 'flow' | 'grid' | 'focus';

/**
 * The dashboard's arrangement at the cursor — parsed from the session's
 * `layout:dashboard` fold (the `navigate` verb's layout namespace, LY-1), so
 * seeking / switching paths / walking present-mode bookmarks restores it. The
 * cockpit is DRIVEN by this (never self-stateful).
 */
export interface LayoutView {
  readonly preset: LayoutPreset;
  /** Chart-cell ids in display order; empty = the consumer's own order. */
  readonly order: readonly string[];
  /** The maximized chart in the `focus` preset; null = the first cell. */
  readonly focusId: string | null;
}

/** What `SessionView.setLayout` accepts — any subset; each prop lands its own commit. */
export interface LayoutChange {
  readonly preset?: LayoutPreset;
  readonly order?: readonly string[];
  readonly focusId?: string;
}

/**
 * ONE LAYOUT NOTE, for a scope this library never heard of — the generic door
 * (`SessionView.setLayoutNote`).
 *
 * WHY IT EXISTS: `setLayout` takes three fixed props on the cockpit's scope and
 * `setSheetArrangement` takes four on a sheet's, so a THIRD-PARTY scope — a
 * desk with panes of its own — had no door at all. The worked consumer rode the
 * cockpit's `order` because a cell permutation is honestly what it had
 * (`vizfootprint-demo` · `web/src/workbench/README.md`), and a desk with a
 * SECOND arrangement prop would have had nowhere to go.
 *
 * Three fixed props is not a vocabulary; a (scope, prop, value) triple is.
 */
export interface LayoutNote {
  /** The scope segment of the identity: the note lands under `layout:${scope}` (LY-1). */
  readonly scope: string;
  /** Which arrangement prop this act is about — last-wins per (scope, prop). */
  readonly prop: string;
  /**
   * The value, as the commit will carry it: a plain string, which is what a
   * layout note IS at the session tier.
   *
   * WHY NOT a typed union with a codec per shape: that is
   * `../sheet/arrangement.ts`'s job for the props IT owns, and a host's scope
   * has props this library cannot know the shape of. A host with a LIST is not
   * left to invent a grammar either — `../layout/arrangement.ts` ·
   * `cellOrderToLayoutValue` / `cellOrderFromLayoutValue` is exported for exactly that,
   * and it is the same codec the cockpit's own order rides.
   */
  readonly value: string;
  /**
   * THE HOST'S OWN WORDS for what this act did — what the commit rail shows.
   *
   * NOT optional, and that is the finding this door exists to answer:
   * `setLayout` composes its sentence internally, so a rail reads a machine
   * list (`layout order: a, b, c`) where the sheet's acts read *"moved region
   * first"*. A host must be able to say what its own act did, in its own
   * vocabulary, or the only account a reader has of the act is a value.
   */
  readonly words: string;
}

/** The render-safe default arrangement (no layout note landed yet). */
export function defaultLayout(preset: LayoutPreset = 'flow'): LayoutView {
  return { preset, order: [], focusId: null };
}

/**
 * Parse the wire's plain-string layout props (`layouts.dashboard`) into the
 * typed view. Defensive: an unknown preset string folds to `flow`, a blank
 * focus to null — a stale or foreign wire renders the honest default, never
 * crashes.
 */
export function parseLayout(raw: Readonly<Record<string, string>> | undefined, fallback: LayoutPreset = 'flow'): LayoutView {
  const preset: LayoutPreset = raw?.['preset'] === 'grid' || raw?.['preset'] === 'focus' || raw?.['preset'] === 'flow' ? raw['preset'] : fallback;
  // ONE codec for this prop, and it is `../layout/arrangement.ts`'s — the joined
  // form every older trace holds, and the JSON form a cell id carrying the
  // separator now round-trips through. A second reader here is exactly the drift
  // that made a consumer refuse such a name at its own door.
  const order = cellOrderFromLayoutValue(raw?.['order']);
  const focusRaw = raw?.['focus'];
  const focusId = focusRaw !== undefined && focusRaw.length > 0 ? focusRaw : null;
  return { preset, order, focusId };
}

/**
 * An agent-authored chart (RP-3): a runtime-proposed spec that passed the
 * governed pipeline (schema-valid → capability-check → LORD++ hypothesis) and
 * is now a real, renderable cockpit cell. The `spec` is the gated Vega-Lite
 * JSON a consumer binds via its own RP-2 bridge (the ui package never depends
 * on a bridge — the consumer supplies the renderer).
 */
export interface ChartCellView {
  readonly chartId: string;
  /** The synthetic view identity `chart:${chartId}` — its crossfilter self-exclusion key. */
  readonly viewId: string;
  /** The gated spec (opaque JSON; the host owns the data channel). */
  readonly spec: unknown;
  /** The chart's ledgered claim (inert text). */
  readonly claim: string;
  /** Who authored the proposal (agent-authored provenance). */
  readonly authoredBy: Actor;
  /** Its row position in the online-FDR ledger. */
  readonly ledgerStep: number;
}
