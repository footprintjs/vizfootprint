import type { Bindings, EncodingRules, EncodingPorts } from '../types.js';
import type { GraphReading, GraphFact } from '../graphReading.js';
import type { FitColumn } from '../whatFits.js';
import type { AbsenceDecl } from '../../def/types.js';

/** How many proposals come back when the caller states no limit. */
export const PROPOSAL_LIMIT = 8;

/** How many of a channel's fitting columns, in the recommender's order, a proposal may be built from. */
export const PROPOSAL_CANDIDATES = 4;

/** How many bindings of ONE chart kind are enumerated. Four candidates on three channels is sixty-four, so no built-in kind reaches it. */
export const PROPOSAL_BINDINGS = 64;

/**
 * The offer's own sentences.
 *
 * They are not in `sentences.ts` on purpose: that file is the VALIDATOR's, and
 * every line in it is a refusal read by the three doors. These are the offer's
 * — what a channel takes, and what was not enumerated — and nothing judges
 * anything with them.
 */
export const OFFER_SENTENCES = Object.freeze({
  accepts: 'the {channel} of a {chart} takes {accepts}',
  scale: 'the {channel} of a {chart} takes a {needScale} column',
  roles: 'the {channel} of a {chart} takes {roles}',
  any: 'the {channel} of a {chart} takes any column',
  unranked: 'the recommender that ranked "{column}" for {channel} gave no reason',
  channelCapped: 'the {channel} of a {chart} had {n} columns that fit, and only the first {cap} were built into a proposal — the recommender’s own order decided which',
  bindingsCapped: 'a {chart} had more than {cap} bindings to try; the {cap} best-ranked were tried and the rest were not',
  limited: '{n} proposals were found and the first {limit} came back — ask for a larger limit to see the rest',
  empty: '"{column}" has no value in any row, so no chart was proposed with it — every chart of it would be empty',
  note: '"{column}" is a declared note, so no chart was proposed with it — a note is free text a chart does not read',
  rowName: 'no {chart} was proposed with "{column}" on {channel}: it holds {cardinality} different values in {nonMissing} cells, so nearly every row would be a group of its own and the {channel} would group nothing — a label or a tooltip may carry it',
  oneValue: 'no {chart} was proposed of only {columns}: every column it would bind holds one value in every row that has one, so the picture would show no difference',
});

/** A chart kind and the channels a proposal of it must bind. */
export interface ProposalKind {
  readonly chartKind: string;
  readonly channels: readonly string[];
}

/** One whole chart, offered. */
export interface ChartProposal {
  readonly chartKind: string;
  /** channel → the column offered for it. */
  readonly channels: Bindings;
  /** channel → why: what the channel takes, and why this column was offered for it. */
  readonly reasons: Readonly<Record<string, string>>;
  /**
   * How far this binding sat from the recommender's first choices: the sum of
   * each channel's OFFER INDEX, so 0 means every channel took the one the
   * policy offered first. Lower is offered first — a COST, not a score, and
   * named that way deliberately: "score" reads as higher-is-better to everyone
   * who has ever seen one, and a name that fights its own semantics is a bug
   * waiting for a consumer. It is derived from the reasons rather than a
   * judgement standing beside them, and it measures nothing but the ranks.
   */
  readonly cost: number;
}

/** The proposals, and what was left out of them. */
export interface ChartProposals {
  readonly proposals: readonly ChartProposal[];
  /**
   * A sentence per thing left out: each column never proposed (no value in any
   * row, or a declared note), then each cap that bit. Empty when every column
   * was offered and everything was enumerated.
   */
  readonly notEnumerated: readonly string[];
  /**
   * The graph reading in force, when the caller stated a `graph` fact: which of
   * the two pictures of a graph reads better here, and WHY, with its study
   * named (`../graphReading.ts`). It is a ruling, never a refusal — the offer
   * still carries both pictures if both fit, with the preferred one first.
   */
  readonly reading?: GraphReading;
}

export interface ProposeChartsInput {
  /** Scope candidates before ranking and require every named field on each returned chart. */
  readonly fields?: readonly string[];
  /** Host registration for this slice. Distinct region values must each name exactly one feature. */
  readonly geometry?: {
    readonly field: string;
    readonly values: readonly string[];
    readonly featureKeys: readonly string[];
  };
  /**
   * The described table plus the person's declarations — `whatFits`'s own
   * column shape. Hand on the counts (`cardinality`, `nonMissing`, and the
   * table's `rows`): a column with no value is never proposed, and the default
   * ranking offers a sparse one last and says what it read. Without them
   * nothing is assumed, and the reasons say the count was not given.
   */
  readonly columns: readonly FitColumn[];
  /** The table's absence declaration, when it declared one — bare or a LIST, since silence belongs to a column (`../../data/silence.ts`); handed straight to {@link resolveFacets}. */
  readonly absence?: AbsenceDecl | readonly AbsenceDecl[];
  /** The rule set the def carries (or would carry) — its `channels` also widen which kinds are proposed. */
  readonly rules?: EncodingRules;
  /** The ports a build would pass. With no `recommender` among them, {@link policyRecommender} ranks. */
  readonly ports?: EncodingPorts;
  /** How many proposals to return. Default {@link PROPOSAL_LIMIT}. */
  readonly limit?: number;
  /**
   * What is known about the GRAPH these columns describe, when they describe
   * one: how many nodes, how many edges (or the density outright), what the
   * reader is asking, and whether they can explore it. Stating it turns on the
   * reading rule — the offer comes back with a `reading` naming which of the
   * two pictures of a graph reads better here and why, and the two are ordered
   * by it. Absent = no ruling, no reordering; nothing else changes.
   */
  readonly graph?: GraphFact;
  /**
   * The kinds to propose, and the channels each must bind. Default: every kind
   * the requirement tables know, with its own non-optional channels.
   *
   * A caller states this when it can only DRAW some of them, or draws one with
   * channels of its own — the studio wizard's `bar` binds `category` and counts
   * rows, where the library's binds `x` and `y`. A proposal it cannot draw is a
   * proposal it must not offer, so it says which it can.
   */
  readonly kinds?: readonly ProposalKind[];
}
