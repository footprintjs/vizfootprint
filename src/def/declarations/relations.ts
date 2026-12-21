/** One declared view: its actor identity + resolved capability envelope. */
/**
 * A grain, declared: the group keys the marks at ONE ADDRESS aggregate over
 * (`[]` = rows).
 *
 * A GRAIN IS DECLARED WHERE THE MARKS ARE (../README.md, law 6c): `viewId` names
 * the place that draws them — a view's own id, or a LAYER's address
 * (`../layerAddress.ts` · `layerAddress`, since an address reads as a viewId
 * everywhere a viewId is accepted), one grain per address. A FRAME declares
 * none: it draws nothing of its own, and the door refuses a grain there with
 * the addresses of the layers that do.
 */
export interface GrainDecl {
  /** The place whose marks these keys describe: a view's id, or a layer's address. */
  readonly viewId: string;
  readonly keys: readonly string[];
}

// ── Relations: edges between TABLES (the link graph is edges between VIEWS). ──

/** The two cardinalities a relation may declare. Declared, never inferred from the rows. */
export const RELATION_KINDS = ['many-to-one', 'one-to-one'] as const;

export type RelationKind = (typeof RELATION_KINDS)[number];

/** The two ends of an edge, as a relation may declare them. */
export const EDGE_ENDS = ['source', 'target'] as const;

/** Which end of an edge a column holds: where the edge starts, or where it leads. */
export type EdgeEnd = (typeof EDGE_ENDS)[number];

/** One end of a relation: a column of a declared table. */
export interface RelationEnd {
  readonly table: string;
  readonly column: string;
}

/**
 * A relation points at an IDENTITY: `to.column` must be the declared
 * `data[to.table].key`, and `from.column` a column of `from.table`. `kind`
 * defaults to `many-to-one`; `label` is prose, inert.
 *
 * `end` gives a network its DIRECTION. An edge is two relations from one table
 * to one key; `end: 'source'` on one and `end: 'target'` on the other says
 * which column the edge starts at. Both or neither: with neither the edge has
 * no direction, and nothing about the dashboard changes.
 *
 * Validated by `../relations.ts`; the laws with an example each are in
 * `../README.md`.
 */
export interface RelationDecl {
  readonly from: RelationEnd;
  readonly to: RelationEnd;
  readonly kind?: RelationKind;
  readonly label?: string;
  readonly end?: EdgeEnd;
}

/**
 * A relation as the RUNTIME holds it: the declaration with its `kind` written
 * out (the `LinkDecl` → `LinkEdge` precedent), so a reader of the runtime or
 * the overview never re-derives the default the def left unsaid.
 */
export interface RelationEdge extends RelationDecl {
  readonly kind: RelationKind;
}
