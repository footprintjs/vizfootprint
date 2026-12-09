/**
 * ROVING FOCUS — a list of items that is ONE stop in the tab order.
 *
 * The WAI-ARIA Authoring Practices' roving `tabindex` (the keyboard pattern of
 * the grid, the listbox and the toolbar): exactly one item carries
 * `tabIndex={0}` and every other `tabIndex={-1}`, so Tab enters the list once
 * and leaves it with the next press. Inside, the arrow keys move between the
 * items (Up and Down for a vertical list, Left and Right for a horizontal one),
 * Home and End go to the first and the last, and Page Up and Page Down move a
 * page of items in a vertical list. Moving does not wrap, as in the grid
 * pattern. The keys an item acts on (Enter, Space) are not touched here: they
 * stay the item's.
 *
 * FOCUS IS REMEMBERED BY KEY, not by place. The item that last held focus
 * keeps the stop, so a person who tabs away and back lands where they were,
 * and a re-sort keeps the stop on the same item. When that item leaves the
 * list, the stop goes to the item now at its place (or the last one), and if
 * the item held focus as it left, focus goes with the stop, as the Authoring
 * Practices ask; focus elsewhere on the page is never taken.
 *
 * One list's state; a widget of two directions (a table's header row above
 * its rows) composes two, and asks one before the other (`onKeyDown` answers
 * whether it moved).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface RovingFocusOptions {
  /** The items' keys, in the order they are drawn. Each key is one item. */
  readonly keys: readonly string[];
  /** `'vertical'` (default): Up, Down, Page Up and Page Down move. `'horizontal'`: Left and Right move. */
  readonly orientation?: 'vertical' | 'horizontal';
  /** How many items Page Up and Page Down move in a vertical list. Default 10. */
  readonly pageSize?: number;
}

/** What one item takes. */
export interface RovingItemProps {
  readonly tabIndex: 0 | -1;
  readonly ref: (element: HTMLElement | null) => void;
  /** Focus landing on the item by any means (a click, a screen reader) makes it the stop. */
  readonly onFocus: () => void;
  /** Focus leaving the item while it stays on the page: it no longer holds focus, so its leaving the list later takes nobody's focus. */
  readonly onBlur: () => void;
}

/** The part of a key event this reads. */
export interface RovingKeyEvent {
  readonly key: string;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly preventDefault: () => void;
}

export interface RovingFocus {
  /** The key that holds the one stop: the remembered item, else the item at its place, else the first. `null` for an empty list. */
  readonly active: string | null;
  /** The props of the item `key`. */
  readonly itemProps: (key: string) => RovingItemProps;
  /**
   * A key pressed on an item of this list. When it is a moving key, the stop
   * and the focus move, the browser's own scroll is prevented, and the answer
   * is `true`; any other key is left alone (`false`).
   */
  readonly onKeyDown: (event: RovingKeyEvent) => boolean;
  /** Make `key` the stop and focus it (a key the list does not hold is ignored). */
  readonly focusKey: (key: string) => void;
}

/** The index the stop stands at: the remembered key's place, else the place it last stood at, clamped. */
function stopIndex(keys: readonly string[], key: string | null, lastIndex: number): number {
  if (keys.length === 0) return -1;
  const at = key === null ? -1 : keys.indexOf(key);
  return at >= 0 ? at : Math.min(Math.max(lastIndex, 0), keys.length - 1);
}

/** Where a moving key goes from `at` in a list of `n`, or `null` when the key does not move this list. */
export function rovingTarget(key: string, at: number, n: number, orientation: 'vertical' | 'horizontal', pageSize: number): number | null {
  const [back, forth] = orientation === 'vertical' ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  const clamp = (i: number): number => Math.min(Math.max(i, 0), n - 1);
  if (key === back) return clamp(at - 1);
  if (key === forth) return clamp(at + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  if (orientation === 'vertical' && key === 'PageUp') return clamp(at - pageSize);
  if (orientation === 'vertical' && key === 'PageDown') return clamp(at + pageSize);
  return null;
}

export function useRovingFocus(options: RovingFocusOptions): RovingFocus {
  const { keys, orientation = 'vertical', pageSize = 10 } = options;
  const [remembered, setRemembered] = useState<{ readonly key: string | null; readonly index: number }>({ key: null, index: 0 });
  const elements = useRef(new Map<string, HTMLElement>());
  // the item holding focus now: set when focus lands on it, cleared when focus leaves it for
  // somewhere else on the page. A blur is read after it settles, and only an item still on the page
  // counts as left by focus: a key still held here and gone from the list left WITH focus. (A blur
  // a browser fires while React removes the node is not delivered at all: React's event system is
  // off during its commit.)
  const focused = useRef<string | null>(null);
  const at = stopIndex(keys, remembered.key, remembered.index);
  const active = at < 0 ? null : keys[at]!;

  useEffect(() => {
    const was = focused.current;
    if (was === null || keys.includes(was)) return;
    focused.current = null;
    // the page's focus fell to nothing when the item left; anywhere else, it is not ours to move
    const now = document.activeElement;
    if (active !== null && (now === null || now === document.body)) elements.current.get(active)?.focus();
  });

  const remember = useCallback((key: string, index: number): void => {
    setRemembered((was) => (was.key === key && was.index === index ? was : { key, index }));
  }, []);

  const focusKey = (key: string): void => {
    const index = keys.indexOf(key);
    if (index < 0) return;
    remember(key, index);
    elements.current.get(key)?.focus();
  };

  const onKeyDown = (event: RovingKeyEvent): boolean => {
    // a modified key belongs to the browser or the host (Alt+Arrow is history, Ctrl+Home a page jump)
    if (at < 0 || event.altKey === true || event.ctrlKey === true || event.metaKey === true) return false;
    const to = rovingTarget(event.key, at, keys.length, orientation, pageSize);
    if (to === null) return false;
    event.preventDefault();
    focusKey(keys[to]!);
    return true;
  };

  const itemProps = (key: string): RovingItemProps => ({
    tabIndex: key === active ? 0 : -1,
    ref: (element) => {
      if (element === null) elements.current.delete(key);
      else elements.current.set(key, element);
    },
    onFocus: () => {
      focused.current = key;
      const index = keys.indexOf(key);
      if (index >= 0) remember(key, index);
    },
    onBlur: () => {
      queueMicrotask(() => {
        if (focused.current === key && elements.current.get(key)?.isConnected === true) focused.current = null;
      });
    },
  });

  return { active, itemProps, onKeyDown, focusKey };
}
