import { useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { Point } from 'vizfootprint/interaction';
import type { NearbyMark, PickMode, PickRegion } from './types.js';
import type { RenderSelection } from '../../contract/types.js';
import { pickQuantity, pickKeys, pickRegion } from './selection.js';
import type { createPickPreview } from 'vizfootprint/selection';

type Draft = ReturnType<typeof createPickPreview>;
export interface Controls {
  draft: Draft;
  mode: PickMode;
  marks: () => readonly NearbyMark[];
  choose: (target: string | PickRegion) => boolean;
  clear?: () => void;
  radius?: number;
  field?: string;
}
const ink = 'var(--vzf-brand, currentColor)';

function Outline({ path, mode, radius }: { path: readonly Point[]; mode: PickMode; radius?: number }) {
  if (!path.length) return null;
  const shape = pickRegion(mode, path, radius);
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
export function PickControls({ draft, mode, marks, choose, clear, radius, field }: Controls) {
  const { path } = useSyncExternalStore(draft.subscribe, draft.read, draft.read);
  const [focus, set] = useState<{ draft: Draft; index: number }>();
  const active = !!focus;
  const points = active ? marks() : [];
  const index = focus?.draft === draft ? focus.index : 0;
  const p = active ? points[index] : undefined;
  const regionKeys = mode === 'box' || mode === 'lasso';
  const hint = regionKeys
    ? 'Space sets a vertex. Enter finishes. Escape cancels.'
    : 'Enter or Space picks. Escape cancels.';
  const label = field ? 'Select by ' + mode : 'Inspect by ' + mode;
  function keys(e: KeyboardEvent) {
    if (e.currentTarget.closest('[aria-disabled="true"]')) return;
    const action = pickKeys({ mode, marks: marks(), index, path, radius, canClear: !!clear }, e);
    if (!action) return;
    switch (action.kind) {
      case 'move': set({ draft, index: action.index }); break;
      case 'pick': choose(action.target); break;
      case 'preview': draft.show(action.path, action.message); break;
      case 'clear':
        draft.show();
        clear!();
        break;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  return (
    <>
      <g aria-hidden="true" pointerEvents="none" stroke={ink} fill="none" strokeWidth={2}>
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
        aria-valuenow={Math.min(index + 1, Math.max(1, points.length))}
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
  const accepted = selected?.length ? pickQuantity(selected.length, 'row') + ' selected' + method : '';
  return (
    <span role="status" aria-atomic="true" className="vzf-sr-only">
      {message || accepted || (field ? 'No rows selected by this control' : '')}
    </span>
  );
}
