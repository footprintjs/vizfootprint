import type { ContractGap, RendererArrangement, RendererCallbacks } from '../types.js';

/** Only a mounted, admitted renderer may send an arrangement to its host. */
export function arrangementGuard(
  capable: () => boolean,
  file: (gap: ContractGap) => ContractGap,
) {
  function request(target: string, callbacks: RendererCallbacks, change: RendererArrangement) {
    if (!capable()) {
      const gap = file({
        code: 'arrange-unsupported', op: 'arrange', target,
        detail: `View "${target}" has no active renderer with canArrange.`,
      });
      return { ok: false as const, gap };
    }
    if (!callbacks.onArrange) {
      const gap = file({
        code: 'arrange-unavailable', op: 'arrange', target,
        detail: `The host supplied no arrangement writer for "${target}".`,
      });
      return { ok: false as const, gap };
    }
    callbacks.onArrange(change);
    return { ok: true as const };
  }
  function guard(target: string, callbacks: RendererCallbacks): RendererCallbacks {
    return {
      emit: (emission) => callbacks.emit(emission),
      hover: (keys) => callbacks.hover(keys),
      reencodeRequest: (channel) => callbacks.reencodeRequest(channel),
      navigate: (state) => callbacks.navigate(state),
      ...(callbacks.onArrange && {
        onArrange(change: RendererArrangement) {
          request(target, callbacks, change);
        },
      }),
    };
  }
  return { request, guard };
}
