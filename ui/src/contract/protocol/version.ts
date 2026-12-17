/**
 * The protocol version this build of vizfootprint/ui speaks. 1.1 ADDED the
 * optional `'cell'` emission kind (D30 — a compound two-field selection, one
 * gesture = one commit) and the conformance kit's optional cell arm; a 1.0
 * renderer never declares or emits cells, so the minor stays compatible
 * (same-major binds; minors only add). 1.2 ADDED layers: `RenderState.layers`
 * (one frame over more than one table), the `canLayer` capability, and the
 * per-layer callback bundles on the handshake — every one optional, so a 1.1
 * renderer binds byte-identically and a host that pushes no layers changes
 * nothing. 1.3 ADDED the optional `'neighbourhood'` emission kind (one gesture
 * on a node selects that node AND what it touches) and the conformance kit's
 * optional neighbourhood arm; a 1.2 renderer never declares or emits one, so
 * the minor stays compatible (same-major binds; minors only add). 1.4 ADDED the
 * optional `walk` on a neighbourhood emission — WHICH walk the gesture asks for
 * (`{ derivation, hops?, to? }`: two hops of ego, a path between two nodes, or
 * a whole component). It is optional and absent means the one-hop ego walk
 * every 1.3 renderer emits, so a 1.3 renderer binds and emits byte-identically.
 * 1.5 ADDED `RenderState.frame` — the layers' SHARED SCALES, already folded:
 * per channel the resolution the def declared and, for a shared one, the actual
 * domain over the layers' values. It is one optional field a renderer may read
 * or decline (a 1.4 renderer ignores it and draws each layer on its own scale,
 * exactly as it did before the field existed), so the minor stays compatible.
 * 1.6 ADDED THE LOGARITHMIC AXIS to that same field: a resolved channel may now
 * carry `transform: 'linear' | 'log'` (which CURVE the axis is drawn on) and a
 * quantitative domain may carry `excluded` (how many cells the transform could
 * not place — a zero or a negative number has no logarithm). No new field and
 * no new type: `ResolvedChannel` is the LIBRARY's own shape, imported here, so
 * the two keys arrived on this contract for free the moment `vizfootprint/def`
 * declared them — which is exactly why the axis has one owner. Both are
 * optional and absent unless a def declared a transform, so a 1.5 renderer
 * ignores them and draws the linear axis it always drew; the minor stays
 * compatible. 1.7 ADDED `SelectionClauseView.narrowed` — the contract's half of
 * omit-never-deny: a clause that REACHED this view and said nothing, because
 * the table it reads has no such column, carries the session's own reason
 * (`ReachingClause.narrowed`, quoted, never re-worded) so a renderer can say so
 * where the Sheet already does (`narrowedSaid`). It rides beside the law that
 * makes it true at the fold: a row that does not carry a clause's column is
 * never dropped by it (`selection.ts` · `judgeable`). Optional, and absent
 * whenever the session did not say, so a 1.6 renderer ignores it and draws
 * byte-identically (pinned in `capabilities.test.tsx`); the minor stays
 * compatible. 1.8 ADDED `RenderLayer.selection` — THE FRAME FOLDS PER LAYER:
 * a layer reads the clauses that reached ITS address, folded with ITS clause
 * as self (`selectionForView(selections, layerAddress(viewId, layerId), …)`),
 * and the frame's one `RenderState.selection` is the fallback a 1.7 host still
 * gets, byte-identical. A self-exclusion fold names one address, so a host
 * with several interactive layers used to choose whose clause was "self" and
 * every other layer's own brush read as foreign to itself; now each layer
 * carries the fold at its own address and the session's reach law (which
 * judges each edge against the LAYER's table) and the render tier agree kind
 * by kind. Optional, and absent on every 1.7 frame, so a 1.7 renderer never
 * reads it and draws byte-identically (pinned in `capabilities.test.tsx`);
 * the minor stays compatible. 1.9 ADDED `SelectionClauseView.via` — A CLAUSE
 * TRAVELS A RELATION: a clause that reached this view through a declared
 * relation, because the table it reads lacks the clause's column, arrives at
 * the fold as the session's own `match` on the relation's far column
 * (`SelectionView.travelled`, picked by this view's address — `selection.ts`
 * · `travelledAt`), and `via` says how — the relation, its declared label, the
 * source rows it was folded from, and `from`, the source's own clause as the
 * fold saw it (amended into 1.9 in the same unreleased train, so no consumer
 * ever spoke a 1.9 without it: a walk that travelled by its ids is still the
 * walk on the nodes). The `predicate` beside it judges the far column with no
 * join at this tier (project, never re-derive). Optional, and absent whenever
 * the session did not say, so a 1.8 renderer ignores it and draws
 * byte-identically (pinned in `capabilities.test.tsx`); the minor stays
 * compatible. 1.10 ADDED `HostHandshake.resources` — THE BYTES A PLANE CANNOT
 * SEE: a declared RESOURCE (a protein structure file, a map's geometry — a
 * declared source that is NOT a table, `vizfootprint/source`) offered to the
 * renderer at MOUNT, with the version the carrier vouched for, so a
 * third-party chart receives its geometry through the protocol instead of a
 * factory option no commit can name. It is on the HANDSHAKE and deliberately
 * NOT on {@link RenderState}: state is pushed on every update and bytes are
 * fetched once. Optional, absent when the host bound none, so a 1.9 renderer
 * never reads it and a host that declares no resource hands over a
 * byte-identical handshake; the minor stays compatible. 1.11 ADDED THE SECOND
 * INBOUND CALL — {@link MountedRenderer.bringIntoView}, the `canBringIntoView`
 * capability that guards it, and the two typed gaps it can land. Until it, the
 * protocol had NO inbound direction beyond the frame: a host could recolour a
 * residue a reader had selected and had no way to bring it where the reader
 * could see it, so on a 185-residue structure the marked residue was routinely
 * behind the molecule. Both the method and the flag are optional and a renderer
 * that declares neither is never asked, so a 1.10 renderer binds, draws and is
 * asked byte-identically; the minor stays compatible. 1.12 ADDED ONE SHAPE A
 * SHARED CHANNEL OF {@link RenderState.frame} MAY BE: a channel whose
 * definition declared a curve, a zero line or bounds and for which the fold
 * could read no cell (`UnfoldedDomain`, `vizfootprint/def`). It carries the
 * declaration, `unfolded: true` and `scaleKind`, and NO `scale` and NO
 * `domain`. Until it, such a channel was simply absent, and what was declared
 * on it reached no picture. A renderer that reads `domain` only after matching
 * `scale` to a kind never sees it as a span and draws byte-identically. A
 * renderer that treats "not quantitative and not categorical" as temporal and
 * then reads `domain` (a fall-through) must add the check: such a frame was
 * never handed to it before. The minor stays compatible for the first kind.
 * AMENDED IN THE SAME UNRELEASED TRAIN: a shared channel folded as a category
 * or a date may carry `zero`, the definition's own word echoed where the fold
 * could not apply it, so a renderer can refuse it in words. Optional, and
 * absent on every number axis, so a renderer that never reads it is unchanged.
 * ALSO IN 1.12: a folded temporal domain may carry optional positive dateOrder
 * { compared, conflicted }, counting original string occurrences in its basis.
 * It is not an unreadable/excluded-row count or a safety claim. Old hosts may
 * omit it; old renderers may ignore it. No recorded clause or event changes.
 * 2.0 ADDED the outbound arrangement request (`onArrange`, `canArrange`) and
 * required both sides to speak the new major. 2.1 ADDED `RenderState.notes` —
 * the view's declared notes (`ViewEncodingDecl.notes`), which the overview
 * projects (`ViewView.notes`) and a host passes on as they are, the way it
 * passes the layers. Optional, and absent on a view that declares none, so a
 * 2.0 renderer never reads it and a host that pushes none draws byte-identically;
 * the minor stays compatible. A host can tell a renderer that draws notes by
 * the minor it speaks. 2.2 ADDED `RenderState.hoverPartly` — the hovered row
 * ids that are hovered only IN PART (a row standing for more rows than the
 * hover holds: an aggregate's group of which a cited selection holds some).
 * Optional; a 2.1 renderer ignores it and draws those rows unhovered (never as
 * wholly hovered, because `hover` lists only the whole ids), and a host that
 * pushes none draws byte-identically. The minor stays compatible. 2.3 ADDED
 * `RenderState.fieldLabels` and `RenderLayer.fieldLabels` — what a person
 * declared (a label, a unit) for the fields the view or the layer draws, so a
 * renderer can title an axis "label (unit)" the way a built-in chart mounted
 * directly does. Optional, and absent when nothing is declared for a drawn
 * field; a 2.2 renderer ignores it and prints the field's name, as it always
 * did. A host fills it with `renderFieldLabelsOn(columns, table, encodings)`.
 */
export const RENDERER_PROTOCOL_VERSION = '2.3';

/** The major component of a `major.minor` protocol version, or null when unparseable. */
export function protocolMajor(version: string): number | null {
  const m = /^(\d+)\.\d+$/.exec(version);
  return m ? Number(m[1]) : null;
}

/** Same-major = compatible (see the versioning policy in the file header). */
export function speaksSameMajor(a: string, b: string): boolean {
  const ma = protocolMajor(a);
  const mb = protocolMajor(b);
  return ma !== null && mb !== null && ma === mb;
}
