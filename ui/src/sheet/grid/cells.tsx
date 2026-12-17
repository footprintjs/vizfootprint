import { memo, type JSX, type MouseEvent as ReactMouseEvent } from 'react';
import type { Row, SortSpec } from 'vizfootprint/data';
import { sortArrow } from '../arrangement.js';
import type { SheetColumn } from '../types.js';
import { SHEET_COLUMN_WIDTH } from './metrics.js';
import { columnText } from './status.js';

interface HeaderCellProps {
  readonly name: string;
  readonly facet: SheetColumn | undefined;
  readonly index: number;
  readonly sort: readonly SortSpec[] | undefined;
  readonly canSort: boolean;
  /** The engine's sentence when the ENGINE is why there is no toggle, already resolved by `noSortWords`; absent when there is nothing to say. */
  readonly refusal: string | undefined;
  /** Absent exactly when the host wired no sort door, which is one of the reasons there is no toggle. */
  readonly onToggle: (() => void) | undefined;
  /** The sticky offset in pixels when this column is one of the frozen ones, else absent. */
  readonly frozen: number | undefined;
  /** Whether this header has an arrange menu to open at all — false in Present mode, and wherever the host wired no door. */
  readonly menu: boolean;
  readonly menuOpen: boolean;
  readonly onMenu: () => void;
}

/** One column header: the name, the type the facets settled on, a role badge when the role is worth one, and a sort toggle — or the sentence saying why there is none. */
export function HeaderCell({ name, facet, index, sort, canSort, refusal, onToggle, frozen, menu, menuOpen, onMenu }: HeaderCellProps): JSX.Element {
  const key = sort?.[0];
  const dir = key !== undefined && key.field === name ? key.dir : null;
  const arrow = dir === null ? '' : ` ${sortArrow(dir)}`;
  const role = facet?.role;
  const words = (
    <>
      <span className="vzf-sheet-colname">{name}</span>
      <span className="vzf-sheet-type">{facet?.type ?? 'unknown'}</span>
      {/* the badge marks a role that changes what a column IS — stated as the one EXCEPTION, so a role added to the port's vocabulary cannot silently go unbadged */}
      {role !== undefined && role !== 'dimension' && <span className="vzf-sheet-role">{role}</span>}
    </>
  );
  return (
    <div
      className={`vzf-sheet-cell vzf-sheet-colhead${frozen === undefined ? '' : ' vzf-sheet-frozen'}`}
      role="columnheader"
      aria-colindex={index + 1}
      aria-sort={dir === null ? 'none' : dir === 'asc' ? 'ascending' : 'descending'}
      data-column={name}
      data-vzf="column-header"
      data-field={name}
      style={frozen === undefined ? undefined : { left: frozen }}
    >
      {canSort ? (
        <button type="button" className="vzf-sheet-sort" onClick={onToggle} aria-label={`sort by ${name}`}>
          {words}
          <span className="vzf-sheet-arrow">{arrow}</span>
        </button>
      ) : (
        <span className="vzf-sheet-sort vzf-sheet-nosort">
          {words}
          {/* the mark follows the ORDER, not the door: a header with no toggle is still in whatever order the rows are in */}
          <span className="vzf-sheet-arrow">{arrow}</span>
          {/* the refusal is READ, not hovered for: a tooltip is not an answer */}
          {refusal !== undefined && <span className="vzf-sheet-cannot">{refusal}</span>}
        </span>
      )}
      {/* the arrangement's own door: hide, move, freeze — one gesture, one act. `Enter`
          opens it because a button is a button; the strip below takes the focus. */}
      {menu && (
        <button type="button" className="vzf-sheet-menubtn" aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`arrange ${name}`} data-vzf-menu={name} onClick={onMenu}>
          ⋯
        </button>
      )}
    </div>
  );
}

interface SheetRowProps {
  readonly row: Row;
  readonly index: number;
  readonly columns: readonly string[];
  readonly numeric: readonly boolean[];
  /** How many LEADING columns stay put under horizontal scroll — at least the key. */
  readonly frozenAt: number;
  readonly rowHeight: number;
  readonly focusedRow: boolean;
  readonly focusedCol: number;
  readonly selected: boolean;
  /** The hover owner's look for this row: `all` when its id is hovered (a row is one row), else absent. */
  readonly hovered: 'all' | 'some' | undefined;
  /** The hover owner's words for it (`hovered`), else absent. */
  readonly hoverSaid: string | undefined;
  readonly clickable: boolean;
  readonly onPick: (row: Row) => void;
  readonly onRefuseEdit: (column: string) => void;
}

/** One row: plain text nodes, memoized — a scroll re-renders the rows that moved, never the ones that did not. */
export const SheetRow = memo(function SheetRow({ row, index, columns, numeric, frozenAt, rowHeight, focusedRow, focusedCol, selected, hovered, hoverSaid, clickable, onPick, onRefuseEdit }: SheetRowProps): JSX.Element {
  // the SECOND click of a double-click never selects — the first one already did, exactly as a spreadsheet behaves
  const pick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (event.detail <= 1) onPick(row);
  };
  return (
    <div
      className={`vzf-sheet-row${clickable ? ' vzf-sheet-pickable' : ''}${selected ? ' vzf-sheet-picked' : ''}${hovered === undefined ? '' : ' vzf-hovered'}`}
      role="row"
      aria-rowindex={index + 2}
      aria-selected={selected}
      data-hovered={hovered}
      aria-description={hoverSaid}
      style={{ height: rowHeight }}
      data-row={index}
      onClick={clickable ? pick : undefined}
    >
      {columns.map((name, ci) => (
        <div
          key={name}
          className={`vzf-sheet-cell${numeric[ci] === true ? ' vzf-sheet-num' : ''}${ci < frozenAt ? ' vzf-sheet-frozen' : ''}`}
          role="gridcell"
          aria-colindex={ci + 1}
          tabIndex={focusedRow && focusedCol === ci ? 0 : -1}
          data-vzf-focused={focusedRow && focusedCol === ci ? 'true' : 'false'}
          data-column={name}
          // the cumulative offset the frozen columns stack at — the stylesheet gives every
          // cell ONE width (`SHEET_COLUMN_WIDTH`), which is the only reason it can be computed
          style={ci < frozenAt ? { left: ci * SHEET_COLUMN_WIDTH } : undefined}
          onDoubleClick={() => onRefuseEdit(name)}
        >
          {columnText(row, name)}
        </div>
      ))}
    </div>
  );
});
