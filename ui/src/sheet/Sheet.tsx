/**
 * THE SHEET — a read-only grid over a data session, virtualized in the DOM.
 *
 * The rows on screen are one window the engine answered (`SheetData.rows`),
 * never a copy of the table: the sheet asks for the rows it can show and the
 * engine says how many there are in all. Rows the incoming clauses drop are
 * already absent — the engine filtered them, the sheet did not hide them —
 * and the sheet's OWN clause is excluded by the engine, so selecting a row
 * never makes the sheet's other rows disappear.
 *
 * THE CAPPED SCROLL CANVAS. At 1M rows a true canvas would be 28M pixels tall
 * and no browser will lay that out, so the canvas is capped (`canvasMax`) and
 * the scrollbar becomes a shorter ruler over the same rows. The map is between
 * what can actually be scrolled and what can actually be shown:
 *
 *     scrollTop ∈ [0, canvasHeight − bodyHeight]  ↔  first row ∈ [0, count − visibleRows]
 *
 * Both ends are exact, so the LAST row is always reachable and a row → scroll →
 * row round trip returns the row it started from. The rows layer is drawn from
 * the viewport's top edge (scrolling is row-quantized by construction) and is
 * never allowed to reach past the canvas, which would inflate the scroll height
 * and invent space below the last row.
 *
 * WHAT IT REFUSES, IN WORDS (never silently): a cell edit — the unit is the
 * column, and the next action is an annotation; a row click on a POSITIONAL
 * table — there is no addressable row; a window the engine would not answer,
 * or a data layer that threw — the sentence, beside the rows already on screen,
 * which keep the version they were read at.
 *
 * SORT IS AN ACT, AND THIS SHEET DOES NOT HOLD ONE. The scroll is a read —
 * `offset` moves where you stand in one fixed order — but a sort REPLACES the
 * order, so it changes what row 1 is for every window afterwards. It is
 * therefore the host's, landed on the trace through the verb it already had
 * (`navigate` on `layout:sheet:<viewId>`, the library's LY-1 door) and read
 * back at the cursor, so a reload and a seek both return the order a person
 * left. The sheet asks (`onSort`) and renders what it is given (`sort`); it
 * never remembers one. A sheet given no `onSort` — and a sheet in Present mode,
 * where reading never rearranges — has no toggle at all, the same rule
 * `onSelect` already follows: a door the host did not wire is a door that is
 * closed, never one that half-works. See `./arrangement.ts` for the ruling and
 * `./README.md` for the law.
 *
 * AND SO IS THE REST OF THE ARRANGEMENT. `hidden`, `order` and `frozen` are
 * the same law with the same shape: the sheet renders what it is handed, asks
 * through ONE door (`onArrange(prop, value)` — one prop per gesture, so one
 * commit per gesture), and remembers nothing. Two of them earn the act as
 * plainly as the sort does — HIDING a column changes what the next window is
 * even asked for, and ORDER changes what "the first column" means to every
 * later reader. Three rules are this file's own, because only a grid can keep
 * them: the key column is never hidden and never moved out of first place (it
 * is the row's identity, and a row click selects on it); the ASK carries the
 * arranged VISIBLE projection, so the engine never ships a column nobody is
 * looking at and an export handed the same projection walks the same columns;
 * and a name the trace holds that this table does not have is ignored for that
 * column and SAID ONCE, never a broken grid and never a silent rewrite of the
 * trace. The one read the arrangement does NOT narrow is `find`: which columns
 * are "text" is the library's judgment (`findInView` searches a number column
 * only when it is named), and naming the visible ones here would put a second
 * judge of that question in the grid — see `./README.md`, R4.
 */

import type { JSX } from 'react';
import { arrangementSaid } from './arrangement.js';
import { hoverAttrs, hoverWords, markHover } from '../charts/hover/index.js';
import { SHEET_STATUS_HEIGHT, SHEET_COLUMN_WIDTH, SHEET_ARRANGE_HEIGHT } from './grid/metrics.js';
import { noSortWords, statusWords, narrowedSaid, travelledSaid } from './grid/status.js';
import { SHEET_FIND_HEIGHT } from './grid/find.js';
import type { SheetProps } from './grid/props.js';
import { HeaderCell, SheetRow } from './grid/cells.js';
import { useSheetViewport } from './grid/useSheetViewport.js';
import { useSheetWindow } from './grid/useSheetWindow.js';
import { useColumnMenu } from './grid/useColumnMenu.js';
import { useSheetFocus } from './grid/useSheetFocus.js';
import { useSheetFind } from './grid/useSheetFind.js';
import { useGridKeys } from './grid/useGridKeys.js';

export {
  SHEET_ROW_HEIGHT,
  SHEET_CANVAS_MAX,
  SHEET_STATUS_HEIGHT,
  SHEET_COLUMN_WIDTH,
  SHEET_ARRANGE_HEIGHT,
  SHEET_BORDERS,
  POSITIONAL_REFUSAL,
  type SheetMetrics,
  canvasMetrics,
  rowAtScroll,
  scrollForRow,
} from './grid/metrics.js';
export {
  nextSort,
  SHEET_ENGINE_CANNOT_SORT,
  noSortWords,
  cellText,
  statusWords,
  narrowedSaid,
  travelledSaid,
} from './grid/status.js';
export { SHEET_FIND_HEIGHT, SHEET_CANNOT_FIND, findFrom, findWords } from './grid/find.js';
export type { SheetProps } from './grid/props.js';

export function Sheet(props: SheetProps): JSX.Element {
  const sheetViewport = useSheetViewport(props);
  const sheetWindow = useSheetWindow(sheetViewport);
  const columnMenu = useColumnMenu(sheetViewport, sheetWindow);
  const sheetFocus = useSheetFocus(sheetViewport, sheetWindow);
  const sheetFind = useSheetFind(sheetViewport, sheetFocus);
  const gridKeys = useGridKeys(sheetViewport, sheetWindow, sheetFocus, sheetFind);
  const {
    data, table, selectedRowId, hidden, className, rowHeight,
    win, refused, schemaError, cannotSort, note, scrollTop,
    focus, finding, findText, setFindText, menuFor, setMenuFor,
    rootRef, bodyRef, headRef, findRef, menuRef, askSort,
    ask, canArrange, givenHeight, count, engineCanSort, canSort,
    headHeight, bodyHeight, canvasHeight,
  } = sheetViewport;
  const {
    keyField, asked, ordered, nothingLeft, missing, facetOf,
    numeric, frozenAt,
  } = sheetWindow;
  const { itemsFor, menuItems, closeMenu, runItem, onMenuKeys } = columnMenu;
  const { shownSort, canSelect, rows, rowIds, hovered, start } = sheetFocus;
  const { canFind, findRefusal, runFind, closeFind, onFindKeyDown } = sheetFind;
  const { onKeyDown, selectRow, refuseEdit, onFocusOut, onScroll } = gridKeys;

  // the rows layer may never reach past the canvas: that would inflate the scroll
  // height and invent empty space below the last row
  const room = Math.floor((canvasHeight - scrollTop) / rowHeight);
  const shown = Math.min(rows.length, room);

  return (
    <div ref={rootRef} className={`vzf vzf-sheet${className !== undefined ? ' ' + className : ''}`} style={givenHeight !== undefined ? { height: givenHeight } : undefined} data-vzf="sheet">
      <div className="vzf-sheet-grid" role="grid" aria-label={`the rows of ${table ?? 'the table'}`} aria-rowcount={count + 1} aria-colcount={ordered.length} onKeyDown={onKeyDown} onBlur={onFocusOut}>
        <div className="vzf-sheet-head" role="rowgroup" ref={headRef}>
          <div className="vzf-sheet-row vzf-sheet-header" role="row" aria-rowindex={1} style={{ height: headHeight }}>
            {ordered.map((name, ci) => (
              <HeaderCell
                key={name}
                name={name}
                facet={facetOf(name)}
                index={ci}
                sort={shownSort}
                canSort={canSort}
                refusal={noSortWords(engineCanSort, data.capabilities.refusal ?? cannotSort)}
                onToggle={askSort === undefined ? undefined : () => askSort(name)}
                frozen={ci < frozenAt ? ci * SHEET_COLUMN_WIDTH : undefined}
                menu={itemsFor(name).length > 0}
                menuOpen={menuFor === name}
                onMenu={() => setMenuFor(menuFor === name ? null : name)}
              />
            ))}
          </div>
        </div>
        <div className="vzf-sheet-body" role="rowgroup" ref={bodyRef} style={{ height: bodyHeight }} onScroll={onScroll} data-vzf="sheet-body">
          <div className="vzf-sheet-canvas" role="presentation" style={{ height: canvasHeight }} />
          <div className="vzf-sheet-rows" role="presentation" style={{ top: scrollTop }}>
            {rows.slice(0, shown).map((row, i) => {
              const h = markHover(hovered, [rowIds[i]]); // the hover owner's one question, for a mark of one row
              return (
                <SheetRow
                  key={rowIds[i] ?? String(start + i)}
                  row={row}
                  index={start + i}
                  columns={ordered}
                  numeric={numeric}
                  frozenAt={frozenAt}
                  rowHeight={rowHeight}
                  focusedRow={focus.row === start + i}
                  focusedCol={focus.col}
                  selected={selectedRowId !== undefined && rowIds[i] === selectedRowId}
                  hovered={hoverAttrs(h)['data-hovered']}
                  hoverSaid={hoverWords(h)}
                  clickable={canSelect}
                  onPick={selectRow}
                  onRefuseEdit={refuseEdit}
                />
              );
            })}
          </div>
        </div>
      </div>
      {menuFor !== null && (
        // the arrange strip: paid for out of the BODY, exactly as the find strip and
        // the header's refusal line are — a sheet given a height keeps it, whatever is
        // open inside it. It sits OUTSIDE `role="grid"` (a menu is not a gridcell) and
        // names the column it is about, because it is not drawn under its own header.
        <div className="vzf-sheet-arrange" style={{ height: SHEET_ARRANGE_HEIGHT }} data-vzf="sheet-arrange" role="menu" aria-label={`arrange ${menuFor}`} ref={menuRef} onKeyDown={onMenuKeys}>
          <span className="vzf-sheet-arrangename" role="presentation">
            {menuFor}
          </span>
          {menuItems.map((item) => (
            <button key={item.label} type="button" role="menuitem" className="vzf-sheet-arrangeitem" onClick={() => runItem(item)}>
              {item.label}
            </button>
          ))}
          {/* a pointer's way out, said in words — Esc is the keyboard's */}
          <button type="button" role="menuitem" className="vzf-sheet-arrangeclose" onClick={closeMenu}>
            close
          </button>
        </div>
      )}
      {finding && (
        // the strip sits BETWEEN the grid and the readout: outside `role="grid"`
        // (an input is not a gridcell), and above the sentence it writes into
        <div className="vzf-sheet-find" style={{ height: SHEET_FIND_HEIGHT }} data-vzf="sheet-find" role="search">
          {canFind ? (
            <>
              <input
                ref={findRef}
                className="vzf-sheet-findinput"
                type="text"
                value={findText}
                onChange={(event) => setFindText(event.currentTarget.value)}
                onKeyDown={onFindKeyDown}
                aria-label="find in this table"
                placeholder="find in this table"
              />
              <button type="button" className="vzf-sheet-findnext" onClick={() => void runFind('forward')} aria-label="next match">
                next
              </button>
              <button type="button" className="vzf-sheet-findprev" onClick={() => void runFind('backward')} aria-label="previous match">
                previous
              </button>
              <button type="button" className="vzf-sheet-findclose" onClick={closeFind} aria-label="close find">
                ✕
              </button>
            </>
          ) : (
            // no input at all: one that cannot answer is worse than none, and the
            // sentence says whose refusal it is
            <span className="vzf-sheet-cannot">{findRefusal}</span>
          )}
        </div>
      )}
      <div className="vzf-sheet-status" style={{ height: SHEET_STATUS_HEIGHT }}>
        {/* the readout changes on every scroll: announcing it would talk over everything else */}
        <span className="vzf-sheet-readout" aria-live="off">
          {statusWords(win, shownSort, asked.hidden.length)}
        </span>
        {/* the way back from a hidden column — an ACT, so a sheet with no door has none of it */}
        {canArrange && asked.hidden.length > 0 && (
          <button type="button" className="vzf-sheet-showall" onClick={() => ask('hidden', undefined)}>
            show all
          </button>
        )}
        <span className="vzf-sheet-said" role="status" aria-live="polite">
          {schemaError !== null && <span className="vzf-sheet-refused"> · {schemaError}</span>}
          {refused !== null && <span className="vzf-sheet-refused"> · {refused}</span>}
          {/* what the ARRANGEMENT itself says: the key that cannot be hidden, a name this
              table does not have, an arrangement that left nothing. Said whether or not this
              sheet can arrange anything — a reader of a story page is owed them too. */}
          {arrangementSaid({ key: keyField, hidden, missing, empty: nothingLeft }).map((words) => (
            <span key={words} className="vzf-sheet-refused"> · {words}</span>
          ))}
          {/* a gesture elsewhere that reached this sheet and could judge nothing here — the
              library's own sentence, quoted (`narrowedSaid`). Said in the polite region beside
              the refusals: it is the same register (a fact the rows themselves cannot show) and
              it wears the same word colour, so no new token invents a fourth kind of status. */}
          {narrowedSaid(win).map((words) => (
            <span key={words} className="vzf-sheet-refused"> · {words}</span>
          ))}
          {/* …and a gesture that reached this sheet THROUGH A RELATION, said the same way (`travelledSaid`) */}
          {travelledSaid(win).map((words) => (
            <span key={words} className="vzf-sheet-refused"> · {words}</span>
          ))}
          {note !== null && <span className="vzf-sheet-refused"> · {note}</span>}
        </span>
      </div>
    </div>
  );
}
