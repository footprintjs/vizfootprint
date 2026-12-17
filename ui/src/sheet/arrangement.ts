/**
 * THE ARRANGEMENT — a sheet's sort, what it hides, the order it puts columns
 * in and how many of them stay put, each written down as an ACT.
 *
 * THE LAW IT FOLLOWS: a read asks a question; an ACT changes what the next
 * question is asked of. Scrolling is a read — `offset` moves where you stand
 * in one fixed order, and two people scrolled to different rows have not
 * changed each other's dashboard. A SORT is not that: it replaces the order
 * itself, so it changes what row 1 IS for every window afterwards, including
 * one a story page replays or a colleague opens. The library had already drawn
 * this exact line for the charts — a pan/zoom `navigate` on a declared view
 * lands NO commit (a viewport is never a data claim), while a `layout:${scope}`
 * navigate LANDS one and `rebuildFold` restores it per cursor. The sheet's
 * scroll is the pan/zoom; the sheet's sort is the layout.
 *
 * So the sort lands through the verb it already had. `navigate` on
 * `layout:sheet:<viewId>` (the library's LY-1 door) lands ONE cause-tagged
 * commit that is INERT by construction — it never filters, never enters a row
 * count, never reaches `foldDiff` — and that is why an arrangement can be
 * recorded without becoming a data claim. **No verb was added: the vocabulary
 * stays at ten.**
 *
 * FOUR PROPS ON ONE SCOPE, ONE ACT EACH. `sort`, `hidden`, `order` and
 * `frozen` are each one (scope, prop) pair under `layout:sheet:<viewId>`,
 * last-wins, inert, restored per cursor — the same road, not four roads. Two
 * of them earn the act for the same reason the sort does: HIDING a column
 * changes what the next window is even ASKED for (see `arrangeColumns`), and
 * ORDER changes what "the first column" means to every later reader. `frozen`
 * is the softest of the four — it moves no data — but it rides here because a
 * story page that came back with three columns unstuck from the left edge
 * would be showing a different sheet than the one a person left.
 *
 * WHY THE VALUE IS JSON, and not a joined string like the cockpit's `order`
 * USED TO BE: this folder already ruled on it one file over. `httpSheetData` sends
 * `columns` and `sort` as JSON because "a column may be called `a,b`; a joined
 * list could not carry it" — the same hazard, already decided, so this follows
 * that ruling rather than inventing a second grammar. JSON also round-trips
 * `absent` and a multi-key spec exactly, so nothing is silently truncated.
 * ONE grammar helper (`fromJsonValue`) reads all four props, so there are
 * never four parsers to disagree about a blank value or a poll's `null` leaf.
 * The plain words a person reads on the rail ride the cause's INTENT, exactly
 * as `setLayout`'s do ("layout order: a, b") — the value is for the machine,
 * the intent is for the reader.
 *
 * AND THE COCKPIT NOW FOLLOWS THE RULING THIS FILE MADE. It stayed a joined
 * string, so a consumer riding `layout:dashboard.order` had to REFUSE a cell
 * name carrying the separator at its own door rather than lay a second codec
 * over the same prop. `../layout/arrangement.ts` · `cellOrderToLayoutValue`
 * answers it with the same grammar plus one constraint this file never had —
 * that prop has already landed joined strings on real traces, and a recorded
 * act is never rewritten — so it writes the joined form whenever it survives
 * its own round trip and JSON when it would not. One codec, two arms, every
 * older trace still readable. THIS file needs no such arm: its four props were
 * born JSON.
 *
 * FIRST CUSTOMERS: `<Sheet>` (which no longer holds an arrangement of its
 * own), `SessionView.setSheetArrangement` (the act), and any host reading the
 * arrangement back out of `SessionViewState.layouts` at the cursor.
 *
 * Everything here is a plain function over its arguments — no React, no
 * session, no engine. Given the same layouts map the answers are the same
 * every time, which is what lets a build script, a test and a browser share
 * them.
 */

export {
  SHEET_LAYOUT_PREFIX,
  SHEET_LAYOUT_KIND,
  SHEET_SORT_PROP,
  SHEET_HIDDEN_PROP,
  SHEET_ORDER_PROP,
  SHEET_FROZEN_PROP,
  type SheetLayoutFold,
  type SheetArrangementValues,
  type SheetArrangementProp,
  sheetLayoutScope,
  sheetLayoutViewId,
} from './arrange/schema.js';
export {
  frozenCount,
  sortToLayoutValue,
  sortFromLayoutValue,
  hiddenToLayoutValue,
  hiddenFromLayoutValue,
  orderToLayoutValue,
  orderFromLayoutValue,
  frozenToLayoutValue,
  frozenFromLayoutValue,
  arrangementToLayoutValue,
  sheetArrangementOf,
  sheetSortOf,
  sheetHiddenOf,
  sheetOrderOf,
  sheetFrozenOf,
} from './arrange/codecs.js';
export { type ArrangedColumns, arrangeColumns } from './arrange/columns.js';
export {
  sortArrow,
  sortPhraseOf,
  sortedByWords,
  arrangementWords,
  sortWords,
  arrangementSaid,
} from './arrange/words.js';
export { type SheetArrangeItem, type ArrangeAt, arrangeItems } from './arrange/menu.js';
