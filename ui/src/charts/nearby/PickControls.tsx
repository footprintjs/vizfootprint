import { useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { Point } from 'vizfootprint/interaction';
import type { NearbyMark, PickMode, PickRegion } from './types.js';
import type { RenderSelection } from '../../contract/types.js';
import { quantity } from './selection.js';
import { region, trace, type createPreview } from './region.js';

type Draft = ReturnType<typeof createPreview>;
export interface Controls {
  draft: Draft;
  mode: PickMode;
  marks: () => readonly NearbyMark[];
  choose: (target: string | PickRegion) => boolean;
  clear?: () => void;
  radius?: number;
  field?: string;
  selected?: readonly unknown[];
}
const ink = 'var(--vzf-brand, currentColor)';

function Outline({ path, mode, radius }: { path: readonly Point[]; mode: PickMode; radius?: number }) {
  if (!path.length) return null;
  const shape = region(mode, path, radius);
  if (shape?.mode === 'radius' && Number.isFinite(shape.radius)) {
    return <circle cx={shape.center.x} cy={shape.center.y} r={shape.radius} />;
  }
  if (shape?.mode === 'box') {
    const { left, top, right, bottom } = shape.box;
    return (
      <rect
        x={Math.min(left, right)}
        y={Math.min(top, bottom)}
        width={Math.abs(right - left)}
        height={Math.abs(bottom - top)}
      />
    );
  }
  return <polygon fillRule="evenodd" points={path.map((p) => [p.x, p.y].join(',')).join(' ')} />;
}

/** One keyboard stop even if thousands of observations coincide. Space pins a vertex. */
export function PickControls({ draft, mode, marks, choose, clear, radius, field, selected }: Controls) {
  const { path } = useSyncExternalStore(draft.subscribe, draft.read, draft.read);
  const [focus, set] = useState<{ draft: Draft; index: number }>();
  const active = !!focus;
  const points = active || selected?.length ? marks() : [];
  const index = focus?.draft === draft ? focus.index : 0;
  const p = active ? points[index] : undefined;
  const ids = new Set(selected?.map(String));
  const regionKeys = mode === 'box' || mode === 'lasso';
  const hint = regionKeys
    ? 'Space sets a vertex. Enter finishes. Escape cancels.'
    : 'Enter or Space picks. Escape cancels.';
  const label = field ? 'Select by ' + mode : 'Inspect by ' + mode;
  function keys(e: KeyboardEvent) {
    const points = marks();
    if (e.currentTarget.closest('[aria-disabled="true"]') || !points.length || e.altKey || e.ctrlKey || e.metaKey)
      return;
    const last = points.length - 1;
    const at = points[index]!;
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      Home: 0,
      End: last,
    };
    if (clear && !e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) {
      if (!e.repeat) {
        draft.show();
        clear();
      }
    } else if (Object.hasOwn(moves, e.key)) set({ draft, index: Math.max(0, Math.min(last, moves[e.key]!)) });
    else if (e.key === 'Escape') draft.show();
    else if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat) {
        if (mode === 'nearest') choose(at.id);
        else {
          const next = path.length ? trace(mode, path, at) : [at];
          if (e.key === ' ' && regionKeys) draft.show(next, 'Vertex ' + next.length);
          else {
            const target = region(mode, next, radius);
            if (target) choose(target);
            else draft.show(next, 'Choose another vertex');
          }
        }
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  return (
    <>
      <g aria-hidden="true" pointerEvents="none" stroke={ink} fill="none" strokeWidth={2}>
        {ids.size > 0 &&
          points
            .filter((m) => m.rowIds?.some((id) => id !== undefined && ids.has(id)))
            .slice(0, 256)
            .map((m, i) => <circle key={i} cx={m.x} cy={m.y} r={6} />)}
        {p && <circle cx={p.x} cy={p.y} r={10} strokeDasharray="3 2" />}
        <g fill={ink} fillOpacity={0.08}>
          <Outline path={path} mode={mode} radius={radius} />
        </g>
      </g>
      <g
        role="slider"
        tabIndex={0}
        aria-label={label + '. Arrow keys move between marks. ' + hint + (clear ? ' Delete clears selected rows.' : '')}
        aria-valuemin={1}
        aria-valuemax={Math.max(1, points.length)}
        aria-valuenow={index + 1}
        aria-valuetext={
          p
            ? 'Mark ' + (index + 1) + ' of ' + points.length + ', ' + (p.rowIds?.join(', ') || p.id).slice(0, 160)
            : label
        }
        onKeyDown={keys}
        onFocus={() => set({ draft, index: 0 })}
        onBlur={() => {
          set(undefined);
          draft.show();
        }}
      />
    </>
  );
}

export function PickStatus({ draft, selected, origin, field }: {
  draft: Draft;
  selected?: readonly unknown[];
  origin?: RenderSelection['pickOrigin'];
  field?: string;
}) {
  const { message } = useSyncExternalStore(draft.subscribe, draft.read, draft.read);
  const method = origin ? ' by ' + origin.method + (origin.tied ? ', including ties' : '') : '';
  const accepted = selected?.length ? quantity(selected.length, 'row') + ' selected' + method : '';
  return (
    <span role="status" aria-atomic="true" className="vzf-sr-only">
      {message || accepted || (field ? 'No rows selected by this control' : '')}
    </span>
  );
}
