import type { KernelSliceLimits } from '../../why/types.js';

/** The part of the reader's slice JSON the limits are read from. Structural, so no reader type is re-exported. */
interface ReportedSlice {
  readonly keysReadKind: string;
  readonly readsCoverage?: { readonly steps: number; readonly stepsWithReads: number };
  readonly nodes?: Readonly<
    Record<
      string,
      {
        readonly outsideInputs?: Omit<NonNullable<KernelSliceLimits['outsideInputs']>[number], 'commitId'>;
        readonly outsideInputGap?: NonNullable<KernelSliceLimits['outsideInputGaps']>[number]['reason'];
        readonly incompleteSources?: readonly string[];
        readonly preRunReads?: { readonly keys: readonly string[] };
        readonly preRunBase?: { readonly keys: readonly string[] };
        readonly preRunView?: { readonly keys: readonly string[] };
        readonly absentReads?: Omit<NonNullable<KernelSliceLimits['absentReads']>[number], 'commitId'>;
      }
    >
  >;
  readonly edges?: readonly { readonly overlap?: unknown; readonly basis?: unknown }[];
  readonly truncated?: { readonly byDepth: boolean; readonly byNodes: boolean };
  readonly notes?: readonly { readonly code: string; readonly detail: string }[];
}

/**
 * Everything the reader said its slice could not establish, in this library's
 * own plain shape. A field the reader left out is an empty answer here, never
 * a guess. This is the ONE place the reader's caveats are read: `why()` used to
 * keep the commit ids and drop every one of them, so a slice cut by its budget
 * or fed by an untracked input came back looking complete.
 */
export function sliceLimits(json: ReportedSlice): KernelSliceLimits {
  const nodes = Object.entries(json.nodes ?? {});
  const untracked = nodes.flatMap(([commitId, n]) => (n.incompleteSources !== undefined && n.incompleteSources.length > 0 ? [{ commitId, sources: [...n.incompleteSources] }] : []));
  const preRun = nodes.flatMap(([commitId, n]) => {
    const keys = [...new Set([...(n.preRunReads?.keys ?? []), ...(n.preRunBase?.keys ?? []), ...(n.preRunView?.keys ?? [])])];
    return keys.length > 0 ? [{ commitId, keys }] : [];
  });
  const absentReads = nodes.flatMap(([commitId, { absentReads: none }]) =>
    none === undefined ? [] : [{
      commitId,
      keys: [...none.keys],
      ...(none.elsewhere !== undefined && { elsewhere: none.elsewhere.map(({ key, path, writer }) => ({ key, path, writer })) }),
      ...(none.moreElsewhere !== undefined && { moreElsewhere: [...none.moreElsewhere] }),
    }]);
  const outsideInputs = nodes.flatMap(([commitId, n]) => {
    const input = n.outsideInputs;
    if (input === undefined || ((input.declared?.length ?? 0) === 0 && input.call === undefined)) return [];
    return [{
      commitId,
      ...(input.declared !== undefined && { declared: [...input.declared] }),
      ...(input.call !== undefined && { call: {
        targets: [...input.call.targets],
        ...(input.call.incomplete === true && { incomplete: true as const }),
      } }),
    }];
  });
  const outsideInputGaps = nodes.flatMap(([commitId, n]) =>
    n.outsideInputGap === undefined ? [] : [{ commitId, reason: n.outsideInputGap }]);
  return {
    ...(absentReads.length > 0 && { absentReads }),
    ...(outsideInputs.length > 0 && { outsideInputs }),
    ...(outsideInputGaps.length > 0 && { outsideInputGaps }),
    truncated: json.truncated !== undefined ? { byDepth: json.truncated.byDepth, byNodes: json.truncated.byNodes } : null,
    readsKind: json.keysReadKind,
    readsCoverage: json.readsCoverage !== undefined ? { steps: json.readsCoverage.steps, stepsWithReads: json.readsCoverage.stepsWithReads } : null,
    untracked,
    preRun,
    // `overlap`: a possible source. `basis`: the edge rests on nested rows, so the reader of the key may not
    // have read the part that changed. (`builtOn` is exact by the reader's own account, so it is not counted.)
    uncertainEdges: (json.edges ?? []).filter((e) => e.overlap !== undefined || e.basis !== undefined).length,
    notes: (json.notes ?? []).map((n) => ({ code: n.code, detail: n.detail })),
  };
}
