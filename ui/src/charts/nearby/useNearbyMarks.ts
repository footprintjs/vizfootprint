import { createElement, useMemo } from 'react';
import type { Point } from 'vizfootprint/interaction';
import { usePickGestures } from './usePickGestures.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { useInspection } from './useInspection.js';
import { picker } from './pick.js';
import { createPreview } from './region.js';
import { PickControls, PickStatus } from './PickControls.js';
import { emitPick, quantity, selectedKeys, type PickBinding } from './selection.js';
import type { NearbyMark, NearbyOptions, NearbyPlot, PickRegion } from './types.js';

export function useNearbyMarks(
  options: NearbyOptions | undefined,
  read: () => readonly NearbyMark[],
  plot?: NearbyPlot,
  dropBrush?: () => void,
  binding: PickBinding = {},
) {
  const mode = options?.mode ?? 'nearest';
  const field = options?.field;
  const enabled = options !== undefined;
  useIsomorphicLayoutEffect(() => {
    dropBrush?.();
  }, [enabled, mode, field]);
  const pick = useMemo(
    () => options && picker(read, plot, options),
    [
      read,
      options?.createIndex,
      options?.strategy,
      plot?.left,
      plot?.right,
      plot?.top,
      plot?.bottom,
      plot?.width,
      plot?.height,
    ],
  );
  const draft = useMemo(createPreview, [pick, field, mode, options?.k, options?.maxDistance, binding.ready]);
  const inspection = useInspection(draft, enabled && !field);
  const selected = selectedKeys(field, binding.selection);
  useIsomorphicLayoutEffect(() => {
    draft.show();
  }, [selected]);
  function choose(target: string | Point | PickRegion) {
    if (!pick || !options || (field && binding.ready === false)) return false;
    const method = typeof target === 'string' || !('mode' in target) ? 'nearest' : target.mode;
    let delivered = false;
    const hit = pick(target, {
      ...options,
      onPick(result) {
        const outcome = emitPick(options, method, result, binding);
        delivered = outcome !== 'Unavailable';
        draft.show(
          [],
          delivered
            ? outcome + ', ' + quantity(result.markIds.length, 'mark') + ' by ' + method
            : 'Selection unavailable. No change.',
        );
        inspection.show(method, result);
        options.onPick?.(result);
      },
    });
    if (!hit) {
      inspection.show(method);
      draft.show([], 'No matching marks.');
    }
    return delivered;
  }
  useIsomorphicLayoutEffect(() => {
    if (!options || !pick) return;
    const { bind, bindRegion } = options;
    let active = true;
    bind?.((id) => active && choose(id));
    bindRegion?.((shape) => active && shape.mode === mode && choose(shape));
    return () => {
      active = false;
      bind?.(null);
      bindRegion?.(null);
    };
  }, [
    draft,
    inspection.scope,
    options?.bind,
    options?.bindRegion,
    options?.cells,
    options?.onPick,
    binding.onEmit,
  ]);

  const gestures = usePickGestures(options, plot, mode, draft, choose, dropBrush);
  const active = !!pick && binding.ready !== false;
  const origin = binding.selection?.pickOrigin;
  return {
    ...gestures,
    controls:
      active &&
      createElement(PickControls, {
        draft,
        mode,
        marks: pick.marks,
        choose,
        selected,
        field,
        radius: options?.maxDistance,
      }),
    status: active && createElement(PickStatus, { draft, selected, field, origin }),
    actions: active ? [mode] : [],
    details: !enabled
      ? {}
      : {
          ...inspection.details,
          pickMode: mode,
          pickReady: active,
          pickCommits: !!field && !!binding.onEmit && active,
          ...(mode === 'nearest' && { neighborCount: options?.k ?? 1 }),
          ...(selected && {
            selectedRows: selected.length,
            ...(origin && {
              recordedPick: origin.method,
              pickedMarks: origin.marks,
              cutoffTies: origin.tied,
            }),
          }),
        },
  };
}
