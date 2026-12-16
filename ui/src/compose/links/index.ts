import { linkedRef } from '../../charts/recordRef.js';
import { scrollMoves } from '../../onScreen/scrollMoves.js';

import { affected, attention } from './attention.js';
import { companions, membershipOf, validKey, type Entry, type Membership } from './members.js';
import type { RecordGroup, RecordKey, RecordRef } from './types.js';
export type { RecordGroup, RecordKey, RecordRef } from './types.js';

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

  const { clear, point, endPoint, listen, forget } = attention(show, hide);

  function hide() {
    if (!active) return;
    const { stop } = active;
    active = undefined;
    stop();
    onChange?.(null);
  }

  function show(key: RecordKey, view: string, from?: Entry) {
    hide();
    const marks = companions(groups, view, key);
    if (!marks) return false;
    const source = marks[0]!;
    if (from && source !== from) return false;
    const win = source.element.ownerDocument.defaultView;
    if (!win) return false;
    for (const { element } of marks) element.setAttribute(cue, from ? 'viewer' : 'guide');
    const scrolled = (event: Event) => {
      if (marks.some(({ element }) => scrollMoves(event, element))) clear();
    };
    win.addEventListener('scroll', scrolled, true);
    win.addEventListener('resize', clear);
    active = { key, source, stop() {
      for (const { element } of marks) element.removeAttribute(cue);
      win.removeEventListener('scroll', scrolled, true);
      win.removeEventListener('resize', clear);
    } };
    onChange?.(key);
    return true;
  }

  function bind(view: string, key: RecordKey | null | undefined): RecordRef | undefined {
    if (!view.trim() || !validKey(key)) return;
    return attach(view, key);
  }

  function bindGroup(view: string, key: RecordKey, group: RecordGroup): RecordRef | undefined {
    if (!view.trim() || !validKey(key)) return;
    const membership = membershipOf(view, group);
    if (membership) return attach(view, key, membership);
  }

  /** Invalidate if the source or a possible participant mounts or leaves. */
  function invalidate(view: string, key: RecordKey) {
    forget(view, key);
    if (active && affected(active.key, active.source, view, key)) clear();
  }

  function attach(view: string, key: RecordKey, membership?: Membership): RecordRef {
    // Retain the ref across unchanged renders, retire it even when only one
    // member changes. This identity lives in a WeakMap and never in the DOM.
    const identity = membership
      ? { owner: bindGroup, view, key: JSON.stringify([key, membership.target, [...membership.keys]]) }
      : { owner: groups, view, key };
    let previous: Entry | undefined;
    return linkedRef(identity, (element, events) => {
      previous?.detach();
      if (!element || closed) return;
      invalidate(view, key);
      const group = groups.get(key) ?? new Set<Entry>();
      groups.set(key, group);
      const entry: Entry = { view, element, membership, detach() {
        previous = undefined;
        stop();
        group.delete(entry);
        if (!group.size) groups.delete(key);
        invalidate(view, key);
      } };
      group.add(entry);
      previous = entry;
      const stop = listen(events ?? element, { key, view, entry });
    });
  }

  return {
    bind, bindGroup, clear, point, endPoint,
    dispose() {
      closed = true;
      clear();
      for (const group of groups.values()) for (const entry of group) entry.detach();
    },
  };
}
