import { useEffect, useRef, useState } from 'react';
import { themeRoot } from '../../theme/root.js';
import type { LayoutPreset } from '../../adapter/types.js';
import { cockpitSlots } from '../arrangement.js';
import type { VizCockpitProps } from './props.js';
import { orderCharts } from './geometry.js';

export function useCockpitControls(props: VizCockpitProps) {

  const { theme, layout } = props;
  const show = props.slideshow;
  const showing = show?.active === true;
  // nothing is recorded in a slideshow: the cockpit is read-only while the show runs, whatever the host passed
  const readOnly = props.readOnly === true || showing;
  const reports = props.reports ?? [];
  const appearance = themeRoot(theme, props.mode, props.style);

  // ── LY-1: the driven arrangement ──
  const preset: LayoutPreset = layout?.preset ?? 'flow';
  const charts = orderCharts(props.charts ?? [], layout?.order ?? []);
  const focusedId =
    preset === 'focus' && charts.length > 0
      ? layout?.focusId !== null && layout?.focusId !== undefined && charts.some((c) => c.id === layout.focusId)
        ? layout.focusId
        : charts[0]!.id
      : null;
  // WHERE EVERY CELL LIVES — homes first, the lift second (`./arrangement.ts`)
  const slots = cockpitSlots(charts.map((c) => c.id), focusedId);
  const canArrange = layout !== undefined && props.onLayoutChange !== undefined && !readOnly;

  const stripRef = useRef<HTMLDivElement | null>(null);
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [timeSlot, setTimeSlot] = useState<HTMLDivElement | null>(null);
  const hasMenu = props.menu !== undefined && props.menu.length > 0;
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuListRef = useRef<HTMLDivElement | null>(null);
  // the show's callbacks ride a ref: the effects below depend on `showing` alone, so a host that rebuilds the
  // slideshow object every render (the demo does) never tears the screen down between bookmarks
  const showRef = useRef(props.slideshow);
  showRef.current = props.slideshow;
  /** Close from the keyboard or an act: focus goes back to ☰ (a click outside closes without moving focus — the person is elsewhere). */
  const closeMenu = (): void => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  };
  // the menu closes on Escape (focus back on ☰) and on a click outside it; while open, the arrows rove its items
  useEffect(() => {
    if (!menuOpen) return;
    // the list is mounted while menuOpen renders it — unless the host shrank `menu` to nothing meanwhile
    const items = (): HTMLElement[] => {
      const list = menuListRef.current;
      /* v8 ignore next -- the host emptied the menu while it was open: the list is gone */
      if (list === null) return [];
      return [...list.querySelectorAll<HTMLElement>('[role="menuitem"], [data-time-overflow] button')];
    };
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = items();
      /* v8 ignore next -- the host emptied the menu while it was open: nothing to rove */
      if (list.length === 0) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[next]!.focus();
    };
    const onDown = (e: PointerEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeMenu reads refs and a setter only
  }, [menuOpen]);
  // a show takes the strip away: the menu cannot stay open under it
  useEffect(() => {
    if (showing) setMenuOpen(false);
  }, [showing]);

  return {
    layout, show, showing, readOnly, reports, appearance,
    preset, charts, focusedId, slots, canArrange, stripRef,
    page, setPage, openId, setOpenId, menuOpen, setMenuOpen,
    timeSlot, setTimeSlot, hasMenu, menuRef, menuButtonRef, menuListRef,
    showRef, closeMenu,
  };
}
