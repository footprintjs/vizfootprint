// Implementation and design notes in arrange/README.md.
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
