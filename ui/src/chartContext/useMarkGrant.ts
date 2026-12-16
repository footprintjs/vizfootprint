import { useMemo } from 'react';
import type { MarkScreen } from '../contract/locate.js';

type MarkGrant = MarkScreen | ((address: string) => MarkScreen | undefined);

/** Resolve a host grant only when a permitted root actually mounts. */
export function useMarkGrant(screen: MarkGrant | undefined, id: string) {
  return useMemo((): MarkScreen | undefined => {
    if (typeof screen !== 'function') return screen;
    let binding: MarkScreen | undefined;
    return {
      attach(read) {
        binding = screen(id);
        return binding ? binding.attach(read) : () => {};
      },
      changed() { binding?.changed?.(); },
    };
  }, [screen, id]);
}
