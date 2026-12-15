import type { Entry } from './members.js';
import type { RecordKey } from './types.js';

interface Held { view: string; key: RecordKey; entry: Entry }

/** A change to a destination can retire a group even when a guide covers it. */
export function affected(key: RecordKey, source: Entry, view: string, changed: RecordKey) {
  const members = source.membership;
  return (key === changed && (!members || source.view === view)) ||
    (members?.target === view && members.keys.has(changed));
}

/** Pointer and keyboard belong to the viewer. A temporary guide can cover
 * either, but its timeout must never dismiss the viewer's newer preview. */
export function attention(show: (key: RecordKey, view: string, source?: Entry) => boolean, hide: () => void) {
  let pointer: Held | undefined;
  let focus: Held | undefined;
  let guiding = false;

  function clear() {
    pointer = focus = undefined;
    guiding = false;
    hide();
  }

  function restore() {
    const current = pointer ?? focus;
    if (current) show(current.key, current.view, current.entry);
    else hide();
  }

  function endPoint() {
    if (!guiding) return;
    guiding = false;
    restore();
  }

  function point(view: string, key: RecordKey) {
    guiding = true;
    const shown = show(key, view);
    if (!shown) endPoint();
    return shown;
  }

  function forget(view: string, key: RecordKey) {
    if (pointer && affected(pointer.key, pointer.entry, view, key)) pointer = undefined;
    if (focus && affected(focus.key, focus.entry, view, key)) focus = undefined;
  }

  function listen(target: Element, mark: Held) {
    const enter = (event: Event) => {
      if (event.type === 'pointerenter') pointer = mark;
      else focus = mark;
      guiding = false;
      restore();
    };
    const leave = (event: Event) => {
      const before = pointer ?? focus;
      if (event.type === 'pointerleave' && pointer === mark) pointer = undefined;
      if (event.type === 'focusout' && focus === mark) focus = undefined;
      if (!guiding && before !== (pointer ?? focus)) restore();
    };
    target.addEventListener('pointerenter', enter);
    target.addEventListener('pointerleave', leave);
    target.addEventListener('focusin', enter);
    target.addEventListener('focusout', leave);
    return () => {
      target.removeEventListener('pointerenter', enter);
      target.removeEventListener('pointerleave', leave);
      target.removeEventListener('focusin', enter);
      target.removeEventListener('focusout', leave);
    };
  }

  return { clear, point, endPoint, listen, forget };
}
