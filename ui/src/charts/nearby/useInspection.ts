import { useContext, useMemo, useState } from 'react';
import { Registry } from '../../chartContext/useChartDescription.js';
import type { NearbyPick, PickMode } from './types.js';

/** An inspection has no clause or history entry. A new picture retires its summary. */
export function useInspection(picture: object, enabled: boolean) {
  const store = useContext(Registry);
  const report = enabled && store && store.options.includeHover !== false;
  const scope = useMemo(() => ({}), [store, picture, enabled]);
  const [last, set] = useState<{ picture: object; method: PickMode; ids: readonly string[]; revision: number }>();
  const seen = report && last?.picture === scope ? last : undefined;
  return {
    scope,
    details: seen && {
      inspectedBy: seen.method,
      inspectedMarks: seen.ids.length,
      inspectionRevision: seen.revision,
    },
    show(method: PickMode, result?: NearbyPick) {
      if (!report) return;
      if (!result) return set(undefined);
      const ids = result.markIds;
      set((old) => {
        if (
          old?.picture === scope &&
          old.method === method &&
          old.ids.length === ids.length &&
          ids.every((id, i) => id === old.ids[i])
        )
          return old;
        return { picture: scope, method, ids: ids.slice(), revision: (old?.revision ?? 0) + 1 };
      });
    },
  };
}
