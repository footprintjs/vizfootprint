import { attachVisx, type MarkFrame } from '../contract/locate.js';
import { counted, visibleFrame } from './svgFrame.js';
import type { BoundDescription, ChartContextAdapter, ContextSink } from './types.js';

export type VisxContextAdapter = ChartContextAdapter & ReturnType<typeof attachVisx> & {
  /** Publish the description in a layout effect after the root and its marks commit. */
  commit(description: BoundDescription): void;
};

/**
 * Keep one instance per chart. Bind the adapter once before its first commit.
 * Wire root to the surrounding SVG or group, bar and point to visx innerRefs.
 * Only committed refs count. Supply any omitted count and selection separately.
 */
export function visxAdapter(): VisxContextAdapter {
  type Reader = () => MarkFrame | undefined;
  let mounted: { sink: ContextSink } | undefined;
  let read: Reader | undefined;
  let committed = false;
  let revision = 0;

  // A render can replace several refs. Withdraw the old picture once, and
  // wait for the full set of marks and matching metadata before publishing.
  function invalidate() {
    revision++;
    if (committed) {
      committed = false;
      mounted!.sink.invalidate();
    }
  }
  const refs = attachVisx({
    attach(reader) {
      read = reader;
      return () => {
        read = undefined;
        invalidate();
      };
    },
    changed: invalidate,
  });

  function bind(sink: ContextSink) {
    if (mounted) throw new Error('Use one visx adapter per chart');
    const binding = { sink };
    mounted = binding;
    return () => {
      if (binding !== mounted) return;
      revision++;
      mounted = undefined;
      committed = false;
      sink.dispose();
    };
  }
  function commit(description: BoundDescription) {
    if (!mounted || !read) return;
    const { sink } = mounted;
    const mountedRefs = read;
    const drawing = ++revision;
    const current = () => drawing === revision;
    try {
      // Either DOM inspection or host metadata can trigger another render.
      const frame = visibleFrame(mountedRefs());
      const omitted = description.omitted ?? 0;
      const input = frame && Number.isSafeInteger(omitted) && omitted >= 0
        ? counted(description, frame.marks.length, omitted) : undefined;
      if (!current()) return;
      committed = !!input;
      if (!input) return sink.invalidate();
      sink.commit(input, () => {
        if (!current()) return;
        const live = visibleFrame(mountedRefs());
        if (live && current()) return { ...live, omitted };
      });
    } catch (error) {
      if (current()) invalidate();
      throw error;
    }
  }
  return Object.assign(bind, refs, { commit });
}
