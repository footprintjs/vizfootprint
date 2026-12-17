import { useEffect } from 'react';
import { BAND_FOCUSABLE, SEEK_ONLY, WAS_TABINDEX } from './events.js';
import type { useCockpitControls } from './useCockpitControls.js';

export function usePlayback(cockpitControls: ReturnType<typeof useCockpitControls>) {
  const { showing, readOnly, stripRef, showRef } = cockpitControls;

  /**
   * READ-ONLY MEANS INERT — not merely unclickable.
   *
   * `pointer-events: none` (the `.vzf-readonly` rule) stops the MOUSE and
   * nothing else. Every mark in the band is a focusable node — the charts draw
   * `role="button" tabIndex={0}` rects, and the cockpit's own ✕ clear rides
   * beside them — so Present mode used to say "acting is paused" while Tab
   * still reached a control and Enter still landed a real commit.
   *
   * While read-only, everything focusable in the charts band leaves the TAB
   * ORDER and says it is disabled — everything except a {@link SEEK_ONLY}
   * control, which goes to a moment in the story and is the one thing this
   * mode is for. They stay in the accessibility TREE on purpose: Present mode
   * exists to TELL the story, and a screen-reader user must still be able to
   * read the charts — which `inert`, the other obvious tool, would have
   * hidden outright.
   *
   * A MutationObserver keeps it true: the band's marks are rebuilt whenever
   * the story moves (a seek in Present mode draws new bars, and a new bar is
   * born tabbable), and those rebuilds come from the CHARTS' own renders, not
   * from this component's — so a plain effect would miss them.
   */
  useEffect(() => {
    const band = stripRef.current;
    /* v8 ignore next -- the charts band is unconditional, so the ref is always attached by the time an effect runs */
    if (band === null) return;
    const apply = (): void => {
      const nodes = [...band.querySelectorAll<Element>(BAND_FOCUSABLE)].filter((n) => !n.matches(SEEK_ONLY));
      if (readOnly) {
        for (const n of nodes) {
          if (n.hasAttribute(WAS_TABINDEX)) continue; // already paused — leave the remembered value alone
          n.setAttribute(WAS_TABINDEX, n.getAttribute('tabindex') ?? '');
          n.setAttribute('tabindex', '-1');
          n.setAttribute('aria-disabled', 'true');
        }
        return;
      }
      for (const n of nodes) {
        const was = n.getAttribute(WAS_TABINDEX);
        if (was === null) continue; // never paused (or already restored)
        if (was === '') n.removeAttribute('tabindex');
        else n.setAttribute('tabindex', was);
        n.removeAttribute(WAS_TABINDEX);
        n.removeAttribute('aria-disabled');
      }
    };
    apply();
    // Explore needs no watcher: a node born now is born free. Present does —
    // and the observer watches childList only, so `apply`'s own attribute
    // writes can never re-trigger it.
    if (!readOnly) return;
    const observer = new MutationObserver(apply);
    observer.observe(band, { subtree: true, childList: true });
    return () => observer.disconnect();
    // `readOnly` ALONE: a host that rebuilds its `charts` array every render
    // (most do — the demo polls at 1 Hz) would otherwise tear down and rebuild
    // the observer, and re-query every node in the band, once a second for as
    // long as the show runs. The observer is what catches nodes born later.
  }, [readOnly]);
  // the slideshow's keys: arrows, space and page keys walk the bookmarks, Escape leaves — never while a field or a button has the keyboard
  useEffect(() => {
    if (!showing) return;
    const onKey = (e: KeyboardEvent): void => {
      const show = showRef.current;
      /* v8 ignore next -- a keydown landing between the render that cleared the show and this listener's cleanup: real in a browser, not reachable under act() */
      if (show === undefined) return;
      const el = document.activeElement;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el instanceof HTMLElement && el.isContentEditable)) return; // a field keeps its keys
      if (e.key === ' ' && tag === 'BUTTON') return; // space activates the focused button, it does not also advance
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        show.onNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        show.onPrev();
      } else if (e.key === 'Escape') show.onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showing]);
  // the screen is taken while the show runs, and given back when it ends — or the show ends when the browser takes it back (F11, Esc)
  useEffect(() => {
    if (!showing) return;
    const root = document.documentElement;
    let entered = false;
    if (typeof root.requestFullscreen === 'function' && document.fullscreenElement === null) {
      entered = true;
      root.requestFullscreen().catch(() => {
        entered = false; // a browser that refused (no gesture, a policy) — the show still runs, in the window
      });
    }
    const onChange = (): void => {
      if (entered && document.fullscreenElement === null) {
        entered = false;
        showRef.current?.onExit();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (entered && document.fullscreenElement !== null && typeof document.exitFullscreen === 'function') void document.exitFullscreen().catch(() => undefined);
    };
  }, [showing]);
}
