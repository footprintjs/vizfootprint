import { useEffect, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { arrangeItems, type SheetArrangeItem } from '../arrangement.js';
import type { useSheetViewport } from './useSheetViewport.js';
import type { useSheetWindow } from './useSheetWindow.js';

export function useColumnMenu(
  sheetViewport: ReturnType<typeof useSheetViewport>,
  sheetWindow: ReturnType<typeof useSheetWindow>,
) {
  const {
    hidden, order, frozen, menuFor, setMenuFor, headRef,
    menuRef, ask, canArrange,
  } = sheetViewport;
  const { keyField, ordered } = sheetWindow;

  /** What this header's menu offers, and nothing when the host wired no door (R5). */
  const itemsFor = (name: string): readonly SheetArrangeItem[] => (canArrange ? arrangeItems(name, { drawn: ordered, key: keyField, hidden, order, frozen }) : []);
  const menuItems = menuFor === null ? [] : itemsFor(menuFor);

  /**
   * The menu closes and the FOCUS GOES BACK to the header it came from — a menu
   * that closed into nowhere would drop a keyboard person out of the grid.
   *
   * The button is found by walking the header's own buttons rather than by a
   * selector built from the name: a column may be called `a"b`, which no
   * attribute selector could carry (the same hazard this folder's JSON values
   * exist for).
   */
  const closeMenu = (): void => {
    setMenuFor(null);
    /* v8 ignore next -- the header is mounted whenever a menu inside it can be closed; the guard keeps the ref's type honest */
    const buttons = headRef.current?.querySelectorAll<HTMLElement>('[data-vzf-menu]') ?? [];
    for (const button of buttons) if (button.dataset.vzfMenu === menuFor) button.focus();
  };

  /** One item: ONE act, then the menu closes — the arrangement it was built from is now the old one. */
  const runItem = (item: SheetArrangeItem): void => {
    ask(item.prop, item.value);
    closeMenu();
  };

  /** Esc closes and hands the focus back; the arrows walk the items, either axis, wrapping at both ends. */
  const onMenuKeys = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      return;
    }
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault(); // an arrow inside the menu is a move between items, never a scroll
    /* v8 ignore next -- the strip is mounted whenever a key event can reach it; the guard keeps the ref's type honest */
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    // the strip always holds at least the "close" item, so a step always lands on one
    items[(at + step + items.length) % items.length]!.focus();
  };

  // the first item takes the focus when a menu opens — never on first paint (no
  // menu is open then), so the page's own focus is never stolen
  useEffect(() => {
    if (menuFor === null) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuFor]);

  return { itemsFor, menuItems, closeMenu, runItem, onMenuKeys };
}
