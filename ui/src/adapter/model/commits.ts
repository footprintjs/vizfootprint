import type { Actor } from 'vizfootprint/cause';

/** One commit in the append-only, cause-tagged, branching provenance log. */
/** One selection a clear of several cleared: its view, kind and field (a pair kind's joint label), and a pair kind's two columns. */
export interface ClearedView {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  readonly field: string;
  readonly fields?: readonly [string, string];
}

export interface CommitView {
  readonly id: string;
  readonly parent: string | null;
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** For kind:'cell' this is the display-only joint label ("price × category"); the pair rides `fields` (D30). */
  readonly field: string;
  /** For kind:'cell': the two-sided pair `[x side, y side]`, or null for a cleared cell. */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields (D30), or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /** A clear of several selections in one commit (`selections:clear`): the selections it cleared, in order. Absent on every other commit. */
  readonly clears?: readonly ClearedView[];
  /** The principal that authored the commit (`cause.requestedBy`). */
  readonly actor: Actor;
  /** Which family the commit belongs to — interaction, design, analysis, story — derived from its namespace; the log filters by it. Absent = interaction (an older adapter). */
  readonly family?: 'interaction' | 'design' | 'analysis' | 'story';
  /** The human-facing intent string, if the cause carried one. */
  readonly intent?: string;
  /** Cross-tier join key (R10), if stamped. */
  readonly correlationId?: string;
  /** BR-1 provenance: this commit BRINGS OVER (replays) another commit's step. */
  readonly replayedFrom?: string;
  /** BR-1 provenance: this commit UNDOES (reverts) another commit's step. */
  readonly revertOf?: string;
  /** Commit ids that touched the same state on this path since the fork (honest conflict note). */
  readonly conflicts?: readonly string[];
  /** The data versions this commit was true of (table → version), when the tables declare sources. */
  readonly data?: Readonly<Record<string, string>>;
  /** True when a table this commit was true of has since moved to another version — the number it shows may not be reproducible. Omitted if only a 3.x comparison could decide it. */
  readonly dataMoved?: boolean;
  /** Tables with a recorded or current 3.x fallback version. */
  readonly dataNotJudged?: readonly string[];
  /** The tables that moved, each with the version the commit was true of and the version now. */
  readonly moved?: readonly { readonly table: string; readonly from: string; readonly to: string }[];
  /** The RESOURCE versions this commit was true of (name → version), when the def declares resources. */
  readonly resources?: Readonly<Record<string, string>>;
  /** True when a resource this commit was true of has since moved — the same fact as `dataMoved`, about bytes the library never read as rows. */
  readonly resourceMoved?: boolean;
  /** Resources with a recorded or current 3.x fallback version. */
  readonly resourcesNotJudged?: readonly string[];
  /** The resources that moved, each with the version the commit was true of and the version now. */
  readonly movedResources?: readonly { readonly resource: string; readonly from: string; readonly to: string }[];
  /** A short, safe label for a chip/dot — never a raw value dump. */
  readonly label: string;
  // ── derived per build (so components stay dumb) ──
  /** On the active head→root path. */
  readonly onBranch: boolean;
  /** The read-only cursor sits here. */
  readonly isCursor: boolean;
  /** The active branch head sits here. */
  readonly isHead: boolean;
}
