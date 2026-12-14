import { cellOf, rowIdText } from 'vizfootprint/data';
import type { ViewQueryResult } from 'vizfootprint/session';
import { MAX_SCREEN_ROWS, type MarkFrame, type MarkScreen, type ScreenMark } from '../contract/locate.js';
import type { PanelCapture } from './context.js';

type Window = Extract<ViewQueryResult, { ok: true }>;
type Read = () => MarkFrame | undefined;

/** A point renderer can draw with positional fallbacks. Pointing requires the actual window identities. */
function refusal({ count, rowIds, rows, key, positional }: Window) {
  if (count > MAX_SCREEN_ROWS) return 'context_too_large';
  if (positional !== (key === undefined) || new Set(rowIds).size !== count) return 'ambiguous';
  for (const [i, id] of rowIds.entries()) {
    if (typeof id !== 'string' || !id || (key !== undefined && rowIdText(cellOf(rows[i]!, key)) !== id)) return 'ambiguous';
  }
  return undefined;
}

/** Join the committed scatter readers in panel order. Only opaque panel names and display facts leave the grid. */
export function facetScreen(element: Element, screen: MarkScreen) {
  const readers = new WeakMap<PanelCapture['panel'], Read>();
  let active: Read | undefined;
  const detach = screen.attach(() => active?.());
  function changed() {
    screen.changed?.();
  }
  return {
    detach,
    pause() {
      if (!active) return;
      active = undefined;
      changed();
    },
    mount(panel: PanelCapture['panel']): MarkScreen {
      return {
        changed() { if (active) changed(); },
        attach(read) {
          readers.set(panel, read);
          return () => { readers.delete(panel); };
        },
      };
    },
    publish(panels: readonly PanelCapture[], visible: Window, current: () => boolean) {
      const blocked = refusal(visible);
      active = () => {
        if (!current()) return undefined;
        if (blocked) return { element, marks: blocked, omitted: 0 };
        const marks: ScreenMark[] = [];
        let omitted = 0;
        for (const { panel, rows } of panels) {
          if (!rows) continue;
          const frame = readers.get(panel)?.();
          if (!frame || !element.contains(frame.element)) return undefined;
          if (typeof frame.marks === 'string') return { element, marks: frame.marks, omitted: 0 };
          omitted += rows - frame.marks.length;
          for (const mark of frame.marks) {
            marks.push({ ...mark, key: panel.id + '/' + mark.key, label: panel.id + ' · ' + mark.label });
          }
        }
        return { element, marks, omitted };
      };
      changed();
    },
  };
}
