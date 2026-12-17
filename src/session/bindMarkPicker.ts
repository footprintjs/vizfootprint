import type { Cause } from '../cause/index.js';
import type { SearchBox } from '../interaction/pointIndex.js';
import { bindRowKey, selectedRows } from '../selection/picking/emission.js';
import { pickMethod, picker } from '../selection/picking/pick.js';
import type { MarkPickerOptions, NearbyMark } from '../selection/picking/types.js';
import { markKey } from './markKey.js';
import type { InteractionSession } from './contract.js';
import type { DispatchOptions } from './types/dispatch.js';

type Binding = Omit<MarkPickerOptions, 'onPick' | 'mode'> & {
  readonly field: string;
  readonly viewId: string;
  readonly read: () => readonly NearbyMark[];
  readonly plot?: SearchBox;
};

/** One binding per rendered picture. A hit is a proposal until the session accepts it. */
export function bindMarkPicker(session: Pick<InteractionSession, 'dispatch'>, binding: Binding) {
  const { read, plot, viewId } = binding;
  const pick = picker(read, plot, binding);
  return async (target: Parameters<typeof pick>[0], cause: Omit<Cause, 'intent'>, options?: DispatchOptions) => {
    const mode = pickMethod(target);
    let selection: ReturnType<typeof selectedRows>;
    const kind = pick(target, {
      ...binding,
      onPick(hit) {
        const key = markKey(session, viewId, binding.idField);
        selection = selectedRows(bindRowKey(binding, key), mode, hit);
      },
    });
    if (kind !== 'hit') return { kind } as const;
    if (!selection) return { kind: 'unavailable' } as const;
    const { field, values, intent } = selection;
    const result = await session.dispatch({ verb: 'select', viewId, field, values, cause: { ...cause, intent } }, options);
    return { kind: 'dispatched', result } as const;
  };
}
