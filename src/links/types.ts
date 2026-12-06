/**
 * LINKS — the edge layer of the interaction grammar (layer 4).
 *
 * A VIEW has a VOICE: the emission kinds it can produce. An EDGE says what one
 * view's emission does to another view: `filter` drops rows there, `highlight`
 * dims them and keeps them, `navigate` moves the target's viewport and claims
 * nothing about data, `mirror` outlines the same value there, `none` says the
 * link is deliberately off. A GRAPH is the edges plus the DEFAULT rule; the
 * default (today's implicit crossfilter: every view filters every other, self
 * excluded) is MATERIALIZED into explicit edges at declaration, so nothing is
 * ever implicit — an absent edge is a silence, a `none` edge is a fact.
 *
 * Every edge is data: the cockpit renders it, a person edits it, the agent
 * reads it. Charts never see edges; the host applies them.
 */
// type-only, so the cycle with `./reach.ts` (which reads `LinkView` from here) never runs
import type { ReachRelation } from './reach.js';

/**
 * The emission kinds a view can produce — its voice. THE one array literal:
 * every switch over a kind in this package reads its members from here, so a
 * new kind is added once (packet 5 added `neighbourhood`, the one-gesture walk
 * from a node over a declared relation).
 */
export const EMISSION_KINDS = ['point', 'interval', 'cell', 'match', 'neighbourhood'] as const;
export type EmissionKind = (typeof EMISSION_KINDS)[number];

/** What a target does with a source's emission. */
/**
 * The ENCODING kind — an edge that carries a source view's channel BINDING,
 * not a selection. Deliberately outside `EMISSION_KINDS`: a view emits it
 * only by having an encoding surface, the crossfilter default never writes
 * it out (there is no honest sentence for "every chart's encoding follows
 * every other's"), and the probe guard never sees it.
 */
export const ENCODING_KIND = 'encoding' as const;
export type LinkKind = EmissionKind | typeof ENCODING_KIND;
export const LINK_KINDS = [...EMISSION_KINDS, ENCODING_KIND] as const;

/** What a target does with a SELECTION it receives. */
export const LINK_RESPONSES = ['filter', 'highlight', 'navigate', 'mirror', 'none'] as const;
/** What a target does with a BINDING it receives: follow it, or nothing (on purpose). */
export const ENCODING_RESPONSES = ['follow', 'none'] as const;
export type LinkResponse = (typeof LINK_RESPONSES)[number] | (typeof ENCODING_RESPONSES)[number];

/** The responses an edge of `kind` may carry. */
export function responsesFor(kind: LinkKind): readonly LinkResponse[] {
  return kind === ENCODING_KIND ? ENCODING_RESPONSES : LINK_RESPONSES;
}

/** One channel pair an encoding edge follows: the source's `from` channel lands on the target's `to` channel. */
export interface ChannelPair {
  readonly from: string;
  readonly to: string;
}

/** What the target does when the source CLEARS its selection. */
export const LINK_ON_CLEAR = ['leave', 'showAll', 'excludeAll'] as const;
export type LinkOnClear = (typeof LINK_ON_CLEAR)[number];

/** The default rule a graph starts from before declared edges override it. */
export const LINK_DEFAULTS = ['crossfilter', 'none'] as const;
export type LinkDefault = (typeof LINK_DEFAULTS)[number];

/** One field carried from the source's clause to the target's column. */
export interface FieldMapping {
  readonly from: string;
  readonly to: string;
}

/** A DECLARED edge, as the author writes it on the dashboard def. */
export interface LinkDecl {
  readonly source: string;
  readonly kind: LinkKind;
  readonly target: string;
  readonly response: LinkResponse;
  /** Field renames when the source's field is not the target's column. Absent = same field. */
  readonly mapping?: readonly FieldMapping[];
  /**
   * Encoding edges only: WHICH channels follow. Omitted at declaration = every
   * channel both ends declare, by the same name — written out at
   * materialization, never left implicit (law 1).
   */
  readonly channels?: readonly ChannelPair[];
  /** Absent = `showAll` (a cleared source stops filtering the target). */
  readonly onClear?: LinkOnClear;
  /** How the emission folds down to the target's rows — REQUIRED when the edge crosses grains (the source emits over an aggregate the target does not show); a default edge that crosses carries `crossfilter`. */
  readonly fold?: string;
  readonly label?: string;
}

/** An edge in the MATERIALIZED graph — declared, written out from the default rule, or EDITED at run time (a `link` commit). */
export interface LinkEdge extends LinkDecl {
  /** `${source}:${kind}→${target}` — one edge per (source, kind, target). */
  readonly id: string;
  readonly origin: 'declared' | 'default' | 'edited';
  /**
   * WHY THIS EDGE EXISTS ACROSS TWO TABLES: the one-hop relation path the reach
   * law found between the source's table and the target's (`./reach.ts` ·
   * `relationPath`) — present exactly when a DECLARED RELATION joins them,
   * whichever direction it was declared in; absent when the two views draw the
   * same table, or when the tables share only column names (the edge then
   * stands on the shared-column ground, and no relation is the reason).
   * Written at materialize time for default, declared AND edited edges alike:
   * the map says what is true, not who asked.
   *
   * When more than one relation joins the pair, ALL are listed in declaration
   * order; the strategy that travels a clause over the edge is the clause
   * KIND's (`../session/session.ts` · `travelOf`): a semi-join takes the FIRST
   * whose far column the target's table actually has, a walk takes the PAIR
   * its two endpoint columns declare. One hop only — a path through a third
   * table is its own packet.
   */
  readonly via?: readonly ReachRelation[];
}

/** A view as the graph sees it: its id and its voice. */
export interface LinkView {
  readonly viewId: string;
  readonly voice: readonly LinkKind[];
  /**
   * The TABLE this node draws — a layer's own, or the dashboard's default table
   * for a plain view. Absent = unstated, and then never judged (`./reach.ts`).
   * Read by the reach law: an edge carries a sentence about the source's
   * columns to the target's ROWS, so which rows those are is the first thing
   * the law needs.
   */
  readonly table?: string;
  /**
   * THE FRAME IS ITS LAYERS: present exactly when this address reads NO rows
   * itself — the layer addresses that read for it, in declaration order. Never
   * beside `table`: a node of the graph is a place that reads rows, and this
   * one reads them only through the addresses listed here.
   *
   * A layered view binds nothing at its own level unless it declares a
   * non-empty view-level `initial` (`../def/layers.ts` · `readsOwnTable` is
   * the ONE owner of that question); the default rule mints no edge into or
   * out of a frame (`./materialize.ts`), and a declared edge naming one is
   * refused at the door with these addresses as the remedy (`./validate.ts`).
   *
   * WHY the node is LISTED rather than omitted: the map says what a view IS.
   * A reader of the graph — the grammar panel, the agent's `links` menu —
   * still finds the view under its own id, and finds its readers beside it;
   * a view that vanished from `views` would look undeclared, which is a
   * different (and false) sentence.
   */
  readonly frame?: readonly string[];
  /**
   * A PICTURE: present exactly when the view draws a declared picture
   * (`../def/pictures.ts`). It reads no rows (so it never has a `table`) and
   * emits nothing (its `voice` is empty), so the default rule mints no edge
   * into or out of it (`./materialize.ts`), and a declared edge naming it is
   * refused at the door in the picture's words (`./validate.ts`) — never as
   * a view that declared `canProbe: false`, which it may not have.
   */
  readonly picture?: true;
  /** The channels the view's encoding surface declares — present exactly when it has one (so an encoding edge can be judged). */
  readonly channels?: readonly string[];
  /** The GRAIN: the group keys the view's marks stand for ([] = one mark per row); absent = unknown, never judged. */
  readonly grain?: readonly string[];
}

/**
 * A default edge the reach law DECLINED to mint, and why (`./reach.ts`).
 *
 * WHY it is recorded and not merely absent: "declared === drawn" is the law of
 * this package, and a reader of the map who counts n² edges and finds fewer is
 * owed the reason. An absent edge is a silence; a DECLINED one is a fact, and
 * `linksToMermaid` writes each as a note beside the graph it drew.
 */
export interface DeclinedEdge {
  /** `${source}:${kind}→${target}` — the id the edge WOULD have had. */
  readonly id: string;
  readonly source: string;
  readonly kind: LinkKind;
  readonly target: string;
  /** The sentence: `unreachableWords(source, target)`. */
  readonly reason: string;
}

/** The materialized graph the session serves and the cockpit draws. */
export interface LinkGraph {
  readonly default: LinkDefault;
  readonly views: readonly LinkView[];
  readonly edges: readonly LinkEdge[];
  /**
   * The default edges the reach law declined, each with its reason. Absent =
   * none were (which is every graph materialized with no `TableReach` to judge
   * by) — so a graph built before this law is byte-identical.
   */
  readonly declined?: readonly DeclinedEdge[];
}

/** The id every replica of the wire uses for an edge. */
export function edgeId(source: string, kind: LinkKind, target: string): string {
  return `${source}:${kind}→${target}`;
}
