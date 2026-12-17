/**
 * `<VizCockpit>` — the FLAGSHIP layout: everything on one screen, nothing to
 * scroll. The shell locks itself to the viewport (100dvh) and never overflows;
 * neither the page nor the shell ever scrolls at desktop sizes.
 *
 *   top strip     — time travel (a {@link TimeTravelBar} fits here), then the
 *                   LAYOUT SWITCHER (LY-1) when a `layout` is given: Flow / Grid /
 *                   Focus as a keyboard-accessible radiogroup of icons, then the
 *                   ⋯ menu; all in the one control style (`.vzf-control`). A
 *                   second row (`topBelow`) appears under them only when given.
 *   charts        — fill ALL remaining height; each chart is a render prop that
 *                   receives its cell's measured size ({@link ChartFrame}), so
 *                   the SVG scales to its container while staying crisp.
 *   status strip  — one slim line: a status readout (rows selected, provider)
 *                   on the left, REPORT CHIPS on the right. Each chip carries a
 *                   live badge (gap count, discoveries, commits …) so state is
 *                   glanceable while closed, and opens a LARGE frosted-glass
 *                   {@link VizModal} hosting the full panel (CommitLog,
 *                   BranchMap, FdrLedger, …). Consumers can add their own chips
 *                   (e.g. 🐛 Debug) — it is just data.
 *
 * LY-1 — user-pickable, session-carried arrangements. The cockpit is DRIVEN:
 * `layout` (preset / order / focusId — the adapter's `state.layout`, i.e. the
 * session's fold at the cursor) decides the arrangement; every gesture
 * (switcher click, thumbnail click, drag-to-reorder drop) only CALLS
 * `onLayoutChange` — wire it to `view.setLayout` and the arrangement lands as
 * a recorded commit that time-travels with the story. Three presets, v1:
 *   - `flow`  — the weighted band (the original look), wrapped onto the fewest
 *               rows that give every chart its declared `minWidth` (`./flowRows.ts`);
 *   - `grid`  — equal cells, two rows, a column never narrower than a
 *               declared `minWidth` in it (`./gridColumns.ts`);
 *   - `focus` — one maximized chart over a compact thumbnail rail of the
 *               others (scaled-down LIVE cells — same React tree, same keys,
 *               so nothing remounts; each drawn at a size it draws in,
 *               {@link THUMBNAIL_DRAW_HEIGHT} tall at least, and scaled to its
 *               slot as an inert picture; an overlay button swaps focus).
 * Morphs animate transform-only via {@link useLayoutMorph} (FLIP; reduced
 * motion honoured). On narrow screens (≤700px) the charts stay the snap
 * carousel REGARDLESS of preset, and the arrangement controls hide.
 *
 * `readOnly` (present mode) makes the acting charts INERT — dimmed, pointer-
 * blocked, and out of the tab order (a paused control is disabled, never
 * merely unclickable) — while navigation (top strip) and the report chips
 * stay live; the
 * arrangement controls disable — each bookmark restores its OWN layout
 * through the session fold, so present mode replays arrangements, never
 * authors them.
 *
 * This is the ONLY layout shell — every consumer (the gallery, demo-agent)
 * mounts the cockpit as the whole page.
 */

import type { JSX } from 'react';
import { ChartFrame } from '../primitives/ChartFrame.js';
import { Icon } from '../primitives/icons.js';
import { TimeMenu } from './timeMenu.js';
import { VizModal } from './VizModal.js';
import { homeSaid } from './arrangement.js';
import type { VizCockpitProps } from './cockpit/props.js';
import { THUMBNAIL_DRAW_HEIGHT, bandStyle } from './cockpit/geometry.js';
import { useCockpitControls } from './cockpit/useCockpitControls.js';
import { usePlayback } from './cockpit/usePlayback.js';
import { useChartBand } from './cockpit/useChartBand.js';

export type {
  CockpitChart,
  CockpitMenuItem,
  CockpitSlideshow,
  CockpitReport,
  CockpitAside,
  VizCockpitProps,
} from './cockpit/props.js';
export { THUMBNAIL_DRAW_HEIGHT, orderCharts, reorderIds } from './cockpit/geometry.js';

export function VizCockpit(props: VizCockpitProps): JSX.Element {
  const cockpitControls = useCockpitControls(props);
  usePlayback(cockpitControls);
  const chartBand = useChartBand(props, cockpitControls);
  const {
    show, showing, readOnly, reports, appearance, preset,
    charts, focusedId, slots, canArrange, stripRef, page,
    setOpenId, menuOpen, setMenuOpen, timeSlot, setTimeSlot, hasMenu,
    menuRef, menuButtonRef, menuListRef, closeMenu,
  } = cockpitControls;
  const {
    drag, overId, activeReport, flowRoom, rows, flowStyles,
    frameLayout, emitLayout, hasBelow, switcher, beginDrag, onStripScroll,
    goToChart, cellStyle, pauseClick, pauseKey,
  } = chartBand;

  return (
    <div className={`vzf vzf-cockpit-root${showing ? ' vzf-slideshow' : ''}${props.className ? ' ' + props.className : ''}`} {...appearance} data-slideshow={showing ? 'true' : undefined}>
      <div className={`vzf-cockpit${readOnly ? ' vzf-readonly' : ''}`} data-vzf="cockpit" data-readonly={readOnly ? 'true' : 'false'}>
        {readOnly && (
          <div className="vzf-readonly-note" role="status">
            {props.readOnlyNote ?? '👁 Presenting — acting is paused; navigate the bookmarks. Stop presenting to act.'}
          </div>
        )}
        {(props.top !== undefined || switcher !== null || (props.menu !== undefined && props.menu.length > 0) || hasBelow) && (
          <div className="vzf-cockpit-top" data-vzf="cockpit-top">
            {props.top !== undefined && (
              <div className="vzf-cockpit-top-main" data-vzf="cockpit-top-main">
                <TimeMenu.Provider value={hasMenu ? { slot: timeSlot, close: closeMenu } : undefined}>{props.top}</TimeMenu.Provider>
              </div>
            )}
            {switcher}
            {props.menu !== undefined && props.menu.length > 0 && (
              <div className="vzf-cockpit-menu" ref={menuRef} data-vzf="cockpit-menu">
                <button
                  type="button"
                  ref={menuButtonRef}
                  className="vzf-menu-button vzf-control vzf-control-icon"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-controls="vzf-cockpit-menu-list"
                  aria-label="Dashboard menu"
                  title="More"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <Icon name="more" />
                </button>
                {menuOpen && (
                  <div className="vzf-menu-list" id="vzf-cockpit-menu-list" ref={menuListRef} role="menu" aria-label="Dashboard menu">
                    <div ref={setTimeSlot} />
                    {props.menu.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className="vzf-menu-item"
                        data-menu-item={item.id}
                        aria-disabled={item.disabled === true ? 'true' : undefined}
                        onClick={() => {
                          if (item.disabled === true) return; // a disabled item stays readable and focusable; it does nothing
                          closeMenu();
                          item.onSelect();
                        }}
                      >
                        {item.icon !== undefined && (
                          <span className="vzf-menu-icon" aria-hidden="true">
                            {item.icon}
                          </span>
                        )}
                        <span className="vzf-menu-label">{item.label}</span>
                        {item.hint !== undefined && <span className="vzf-menu-hint">{item.hint}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {hasBelow && (
              <div className="vzf-cockpit-below" data-vzf="cockpit-below">
                {props.topBelow}
              </div>
            )}
          </div>
        )}
        {showing && show !== undefined && (
          <div className="vzf-slide-bar" data-vzf="slide-bar" role="toolbar" aria-label="slideshow">
            <div className="vzf-step-group" role="group" aria-label="bookmarks">
              <button type="button" className="vzf-btn" data-slide="prev" disabled={show.index <= 0} onClick={show.onPrev} aria-label="previous bookmark">
                ⟵
              </button>
              <button type="button" className="vzf-btn" data-slide="next" disabled={show.index >= show.count - 1} onClick={show.onNext} aria-label="next bookmark">
                ⟶
              </button>
            </div>
            <div className="vzf-slide-words">
              <span className="vzf-slide-count">
                {show.index + 1} of {show.count}
              </span>
              <span className="vzf-slide-title">{show.title}</span>
              {show.words !== undefined && <span className="vzf-slide-caption">{show.words}</span>}
            </div>
            <button type="button" className="vzf-btn" data-slide="exit" onClick={show.onExit} aria-label="leave the slideshow">
              ✕
            </button>
          </div>
        )}

        <div
          className="vzf-cockpit-charts"
          data-vzf="cockpit-charts"
          data-preset={preset}
          data-flow-rows={flowStyles === undefined ? undefined : rows.length}
          ref={stripRef}
          onScroll={onStripScroll}
          // Read-only: these two swallow an ACT before the mark's own handler
          // sees it (see `pauseClick` / `pauseKey`). Never a seek anchor, and
          // never a key that only moves the keyboard around.
          onClickCapture={pauseClick}
          onKeyDownCapture={pauseKey}
          style={bandStyle(preset, charts, flowRoom)}
        >
          {charts.map((c, i) => {
            const isFocused = focusedId === c.id;
            const isThumb = focusedId !== null && !isFocused;
            const placement = flowStyles?.[i] ?? cellStyle(c.id);
            return (
              <section
                key={c.id}
                className={`vzf-cockpit-cell${isFocused ? ' vzf-focused' : ''}${isThumb ? ' vzf-thumb' : ''}${
                  drag?.id === c.id ? ' vzf-dragging' : ''
                }${overId === c.id ? ' vzf-drop-target' : ''}`}
                data-chart={c.id}
                aria-label={c.label}
                data-focused={isFocused ? 'true' : undefined}
                style={placement}
              >
                {canArrange && (
                  <div
                    className="vzf-drag-handle"
                    data-vzf="drag-handle"
                    title="Drag to reorder"
                    aria-hidden="true"
                    onPointerDown={beginDrag(c.id)}
                  >
                    ⠿
                  </div>
                )}
                {c.onEdit !== undefined && !readOnly && (
                  <button type="button" className="vzf-cell-edit" data-vzf="cell-edit" aria-label={`Edit ${c.label ?? c.id}`} title="Edit this chart" onClick={c.onEdit}>
                    ✎
                  </button>
                )}
                <ChartFrame
                  layout={`${frameLayout}|${isThumb ? 'thumb' : 'cell'}`}
                  thumbnail={isThumb ? { ...(c.minWidth === undefined ? {} : { width: c.minWidth }), height: Math.max(c.minHeight ?? 0, THUMBNAIL_DRAW_HEIGHT) } : undefined}
                >
                  {c.render}
                </ChartFrame>
                {c.onClear !== undefined && c.active === true && (
                  <button
                    type="button"
                    className="vzf-chart-clear"
                    data-vzf="clear-selection"
                    aria-label={`Clear the ${c.label ?? c.id} selection`}
                    // clearing is an ACT: paused in Present mode, and paused
                    // means inert — a `disabled` button, not one the mouse
                    // merely cannot reach (the keyboard could, and did)
                    disabled={readOnly}
                    title={readOnly ? 'Presenting — acting is paused; stop presenting to clear this selection' : "Clear this view's selection (kept as a step, like any act)"}
                    onClick={c.onClear}
                  >
                    ✕ clear
                  </button>
                )}
                {c.caption !== undefined && <div className="vzf-chart-caption">{c.caption}</div>}
                {isThumb && (
                  <button
                    type="button"
                    className="vzf-thumb-overlay"
                    data-vzf="focus-thumb"
                    aria-label={`Focus ${c.label ?? c.id}`}
                    disabled={!canArrange}
                    onClick={() => emitLayout({ focusId: c.id })}
                  />
                )}
              </section>
            );
          })}
          {slots.markerAt !== null && preset === 'focus' && charts.length > 1 && (
            // THE LIFTED CELL'S HOME — a marker, not an empty box and not a ghost
            // of the picture: the statement that this slot is where that cell
            // LIVES, which is the fact that makes the arrangement read as
            // furniture rather than as a shuffle.
            <div
              className="vzf-cell-home"
              data-vzf="cell-home"
              data-home={slots.focus}
              style={{ gridRow: '2', gridColumn: `${slots.markerAt}` }}
            >
              {homeSaid(slots.focus!)}
            </div>
          )}
        </div>

        {charts.length > 1 && (
          <div className="vzf-cockpit-dots" data-vzf="cockpit-dots">
            {charts.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={`vzf-cockpit-dot${i === page ? ' vzf-active' : ''}`}
                aria-label={`go to chart ${i + 1} of ${charts.length}`}
                aria-current={i === page ? 'true' : undefined}
                onClick={() => goToChart(i)}
              />
            ))}
          </div>
        )}

        <div className="vzf-cockpit-status" data-vzf="cockpit-status">
          <div className="vzf-cockpit-readout">{props.status}</div>
          <div className="vzf-cockpit-chips">
            {reports.map((r) => (
              <button
                key={r.id}
                type="button"
                className="vzf-report-chip"
                data-report={r.id}
                aria-haspopup="dialog"
                onClick={() => setOpenId(r.id)}
              >
                {r.icon !== undefined && (
                  <span className="vzf-report-icon" aria-hidden="true">
                    {r.icon}
                  </span>
                )}
                <span className="vzf-report-title">{r.title}</span>
                {r.badge !== undefined && r.badge !== null && <span className="vzf-report-badge">{r.badge}</span>}
              </button>
            ))}
          </div>
        </div>

        <VizModal
          open={activeReport !== null}
          onClose={() => setOpenId(null)}
          size="large"
          name={activeReport !== null ? `report-${activeReport.id}` : undefined}
          title={activeReport !== null ? activeReport.title : undefined}
        >
          {activeReport !== null ? activeReport.content : null}
        </VizModal>
        {props.toast}
      </div>
      {props.aside !== undefined ? (
        <aside
          className={`vzf-cockpit-aside${props.aside.open ? ' vzf-open' : ''}`}
          data-vzf="cockpit-aside"
          aria-hidden={props.aside.open ? undefined : 'true'}
          style={{ ['--vzf-aside-w' as string]: `${props.aside.width ?? 380}px` }}
        >
          <div className="vzf-cockpit-aside-inner" role="complementary" aria-label={props.aside.title} style={{ width: props.aside.width ?? 380 }}>
            <div className="vzf-drawer-head">
              <span className="vzf-drawer-title">{props.aside.title}</span>
              {props.aside.onClose !== undefined ? (
                <button type="button" className="vzf-drawer-close" aria-label="Close" onClick={props.aside.onClose}>
                  ✕
                </button>
              ) : null}
            </div>
            <div className="vzf-drawer-body">{props.aside.children}</div>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
