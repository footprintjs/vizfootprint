/**
 * THE TWO PARTS ONE BAR IS DRAWN WITH, one owner each, so a plain bar and a
 * grouped bar (`./groups/GroupedBand.tsx`) press, read and look the same: the
 * transparent pointer target over its slot column ({@link BarHit}) and the bar
 * itself, the one accessible button ({@link BarButton}).
 */
import type { JSX, PointerEventHandler } from 'react';
import { observeRecord } from './recordRef.js';
import type { RecordRef } from '../compose/links/types.js';
import { MAX_SCREEN_ROWS } from '../contract/locate.js';
import { slotValues, type SlotRow } from '../primitives/slotValues.js';
import type { BarDatum } from './barProps.js';
import { hoverAttrs, hoverClass, markHover, type HoverPort, type MarkHover } from './hover/index.js';
import { markOutline, type useMarkScreen } from './markScreen.js';
import { shareCover, shareTip, type Share } from './share/index.js';

/** Only hover uses the supporting row count. markHover also counts every listed row. */
export function barHover(port: HoverPort | undefined, datum: BarDatum | undefined): MarkHover {
  const rows = datum?.rowCount;
  const total = rows !== undefined && Number.isSafeInteger(rows) && rows >= 0 ? rows : datum?.count;
  return markHover(port, datum?.rowIds, total);
}

/** A press on a bar: plain, or adding to the view's own set (shift, ⌘ or ctrl). */
export type BarPress = (additive: boolean) => void;

interface BarHitProps {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly tip: string;
  readonly onPress: BarPress;
  readonly onPointerDown: PointerEventHandler;
}

/**
 * THE POINTER TARGET — transparent, over the mark's whole slot column, and UNDER the marks
 * so the drawn bar keeps its own hover and its own tooltip (and a browser driver's click on
 * the bar is never intercepted by a sibling it cannot see). It carries the same two gestures
 * the bar does, so a press anywhere in the column lands that bar's selection and a drag-run
 * may start from the empty air above a 3px bar. Never for an EMPTY band: no mark, no target.
 *
 * The library's own precedent, and this one's ONE difference from it: `.vzf-box-hit` and
 * `.vzf-hist-hit` are full-height transparent columns too, and they carry the `role`,
 * the `aria-label` and the keyboard — because a box and a histogram bucket never had one.
 * A BAR already IS the accessible button (role, aria-pressed, aria-label, Enter/Space), so
 * this target is `aria-hidden` and adds no second button per category: one mark, one button,
 * and the target is a pointer affordance only. It is also bounded (`pointerTargetWidth`)
 * where those two take the whole band, so it swallows as little of a stacked frame's canvas
 * as the reachability law allows (the pointer law at `.vzf-frame-over`, styles.css).
 */
export function BarHit({ x, y, width, height, tip, onPress, onPointerDown }: BarHitProps): JSX.Element {
  return (
    <rect
      className="vzf-mark-hit"
      x={x}
      y={y}
      width={width}
      height={height}
      aria-hidden="true"
      onClick={(e) => onPress(e.shiftKey || e.metaKey || e.ctrlKey)}
      onPointerDown={onPointerDown}
    >
      <title>{tip}</title>
    </rect>
  );
}

/** A band must identify one category. Several distinct groups may share it. */
export function barMarkRefusal(categories: readonly string[], rows: readonly SlotRow[], counted: readonly BarDatum[], grouped: boolean) {
  if ([categories, rows, counted].some(values => values.length > MAX_SCREEN_ROWS)) return 'context_too_large';
  if (new Set(categories).size !== categories.length) return 'ambiguous';
  if (!grouped && new Set(counted.map(d => d.category)).size !== counted.length) return 'ambiguous';
  for (const { category, count } of counted) {
    if (typeof category !== 'string' || (typeof count !== 'number' && typeof count !== 'string')) return 'unsupported';
    if (slotValues([category], rows).length !== 1) return 'ambiguous';
  }
  return undefined;
}

interface BarButtonProps {
  readonly recordRef?: RecordRef;
  readonly count: number;
  readonly mark?: {
    readonly bind: NonNullable<ReturnType<typeof useMarkScreen>>;
    readonly category: string;
    readonly group?: string;
    readonly min: number;
    readonly max: number;
  };
  /** The class the selection outline reads (`markClass`). */
  readonly selectedClass: string;
  readonly hovered: MarkHover;
  readonly share: Share;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: string;
  readonly pressed: boolean;
  readonly ariaLabel: string;
  readonly tip: string;
  readonly onPress: BarPress;
  readonly onPointerDown: PointerEventHandler;
}

/** THE BAR, drawn exactly as the data says, and the one accessible button for it: role, aria-pressed, aria-label, Enter/Space. */
export function BarButton(props: BarButtonProps): JSX.Element {
  const { onPress, mark, count } = props;
  const read = mark && props.height > 0 && count >= mark.min && count <= mark.max ? mark.bind({
    address: [mark.category, mark.group],
    label: (mark.group === undefined ? mark.category : `${mark.category} · ${mark.group}`) + shareTip(props.share),
    measure: Number(count),
    outline: markOutline(props.selectedClass !== '', !props.pressed),
  }) : undefined;
  return observeRecord({ read, preview: props.recordRef, value: count, band: true, draw: ref =>
    <rect ref={ref}
      className={`vzf-barrect${props.selectedClass}${hoverClass(props.hovered)}`}
      {...hoverAttrs(props.hovered)}
      x={props.x}
      y={props.y}
      width={props.width}
      height={props.height}
      rx={3}
      fill={props.fill}
      {...shareCover(props.share)}
      role="button"
      tabIndex={0}
      aria-pressed={props.pressed}
      aria-label={props.ariaLabel}
      style={{ cursor: 'pointer' }}
      onClick={(e) => onPress(e.shiftKey || e.metaKey || e.ctrlKey)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onPress(e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      onPointerDown={props.onPointerDown}
    >
      <title>{props.tip}</title>
    </rect>
  });
}
