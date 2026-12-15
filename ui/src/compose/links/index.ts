import { linkedRef } from '../../charts/recordRef.js';

import type { RecordKey, RecordRef } from './types.js';
export type { RecordKey, RecordRef } from './types.js';

interface Entry {
  readonly view: string;
  readonly element: Element;
  readonly detach: () => void;
}

const cue = 'data-vzf-preview';

/**
 * One instance per viewer, dataset and link relation. A preview has no route
 * to the session or the assistant's measurement grant. Native pointing must
 * verify its own target before requesting the optional companion outlines.
 */
export function createRecordLinks({ onChange }: { readonly onChange?: (key: RecordKey | null) => void } = {}) {
  const groups = new Map<RecordKey, Set<Entry>>();
  let closed = false;
  let active: { key: RecordKey; source: Entry; stop: () => void } | undefined;

  function clear() {
    if (!active) return;
    const { stop } = active;
    active = undefined;
    stop();
    onChange?.(null);
  }

  function show(key: RecordKey, view: string, from?: Entry) {
    clear();
    const group = groups.get(key);
    if (!group) return false;
    const marks = [...group].filter(entry => entry.element.isConnected);
    const source = marks.find(entry => entry.view === view);
    // The caller must provide a finer key when several marks in a view
    // represent the same category (e.g. a grouped bar).
    if (!source || (from && source !== from) || new Set(marks.map(m => m.view)).size !== marks.length) return false;
    const win = source.element.ownerDocument.defaultView;
    if (!win) return false;
    for (const { element } of marks) element.setAttribute(cue, from ? 'viewer' : 'guide');
    win.addEventListener('scroll', clear, true);
    win.addEventListener('resize', clear);
    active = { key, source, stop() {
      for (const { element } of marks) element.removeAttribute(cue);
      win.removeEventListener('scroll', clear, true);
      win.removeEventListener('resize', clear);
    } };
    onChange?.(key);
    return true;
  }

  function bind(view: string, key: RecordKey | null | undefined): RecordRef | undefined {
    if (!view.trim() || key == null || (typeof key === 'string' ? !key.trim() : !Number.isFinite(key))) return;
    let previous: Entry | undefined;
    return linkedRef({ owner: groups, view, key }, (element, events) => {
      previous?.detach();
      if (!element || closed) return;
      if (active?.key === key) clear();
      const group = groups.get(key) ?? new Set<Entry>();
      groups.set(key, group);
      const target = events ?? element;
      const enter = () => show(key, view, entry);
      const leave = () => { if (active?.source === entry) clear(); };
      const entry: Entry = { view, element, detach() {
        previous = undefined;
        target.removeEventListener('pointerenter', enter);
        target.removeEventListener('pointerleave', leave);
        target.removeEventListener('focusin', enter);
        target.removeEventListener('focusout', leave);
        group.delete(entry);
        if (!group.size) groups.delete(key);
        if (active?.key === key) clear();
      } };
      group.add(entry);
      previous = entry;
      target.addEventListener('pointerenter', enter);
      target.addEventListener('pointerleave', leave);
      target.addEventListener('focusin', enter);
      target.addEventListener('focusout', leave);
    });
  }

  return {
    bind, clear,
    point: (view: string, key: RecordKey) => show(key, view),
    dispose() {
      closed = true;
      clear();
      for (const group of groups.values()) for (const entry of group) entry.detach();
    },
  };
}
