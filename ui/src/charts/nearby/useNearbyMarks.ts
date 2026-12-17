import { createElement, useMemo } from 'react';
import type { Point } from 'vizfootprint/interaction';
import { usePickGestures } from './usePickGestures.js';
import { matchEmission } from '../../primitives/pointSelect.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { useInspection } from './useInspection.js';
import { createPickPreview } from 'vizfootprint/selection';
import { PickControls, PickStatus } from './PickControls.js';
import { RowOutlines } from './outlines.js';
import { picker, pickField, pickMethod, validateNearby, emitPick, outlineIds, pickQuantity, selectedKeys, type PickBinding } from './selection.js';
import type { NearbyMark, NearbyInput, NearbyPlot, PickRegion } from './types.js';

export function useNearbyMarks(
  options: NearbyInput | undefined,
  read: () => readonly NearbyMark[],
  plot?: NearbyPlot,
  dropBrush?: () => void,
  binding: PickBinding = {},
) {
  if (options) validateNearby(options);
  const mode = options?.mode ?? 'nearest';
  const field = options?.field;
  const key = options && pickField(options);
  const enabled = options !== undefined;
  useIsomorphicLayoutEffect(() => {
    dropBrush?.();
  }, [enabled, mode, field, key]);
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
  const draft = useMemo(createPickPreview, [pick, field, key, mode, options?.k, options?.maxDistance, binding.ready]);
  const inspection = useInspection(draft, enabled && !field);
  const selected = selectedKeys(key, binding.selection);
  const ids = useMemo(
    () => selected ? outlineIds(selected, options?.cells) : binding.selection?.rowOutline,
    [selected, options?.cells, binding.selection?.rowOutline],
  );
  useIsomorphicLayoutEffect(() => {
    draft.show();
  }, [selected]);
  function request(target: string | Point | PickRegion) {
    // No selectable picture yet. Let a tap take the ordinary brush path.
    if (!pick || !options || (field && binding.ready === false)) return 'miss';
    const method = pickMethod(target);
    let delivered = false;
    const hit = pick(target, {
      ...options,
      onPick(result) {
        const outcome = emitPick(options, method, result, binding);
        delivered = outcome !== 'Unavailable';
        draft.show(
          [],
          delivered
            ? outcome + ', ' + pickQuantity(result.markIds.length, 'mark') + ' by ' + method
            : options.idField === null
              ? 'Selection unavailable. Declare a table key that matches the pick field. No change.'
              : 'Selection unavailable. No change.',
        );
        inspection.show(method, result);
        options.onPick?.(result);
      },
    });
    if (hit !== 'hit') {
      inspection.show(method);
      draft.show([], hit === 'miss' ? 'No matching marks.' : 'Selection unavailable. No change.');
      if (hit === 'miss') return 'miss';
    }
    return delivered ? 'delivered' : 'unavailable';
  }
  const choose = (target: string | PickRegion) => request(target) === 'delivered';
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

  const gestures = usePickGestures(options, plot, mode, draft, request, dropBrush);
  const active = !!pick && binding.ready !== false;
  const origin = binding.selection?.pickOrigin;
  return {
    ...gestures,
    outlines: ids?.length && binding.ready !== false
      ? createElement(RowOutlines, { ids, read, plot })
      : null,
    controls:
      active &&
      createElement(PickControls, {
        draft,
        mode,
        marks: pick.marks,
        choose,
        clear: field && selected?.length && binding.onEmit
          ? () => binding.onEmit!(matchEmission(field, null))
          : undefined,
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
          pickCommits: !!key && !!binding.onEmit && active,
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
