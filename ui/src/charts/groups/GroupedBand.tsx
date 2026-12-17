import type { JSX, PointerEventHandler } from 'react';
import { unitSign } from '../../primitives/amount.js';
import { BarButton, BarHit, barHover, type BarPress } from '../barMarks.js';
import type { useMarkScreen } from '../markScreen.js';
import { visibleShare, type BarExtent } from '../barGeometry.js';
import type { BarDatum, VizBarProps } from '../barProps.js';
import { hoverWords, type HoverPort, type HoverVoice } from '../hover/index.js';
import { ShareMark, countWords, totalText, type MarkPart } from '../share/index.js';
import type { BandSlot } from './bandSlots.js';

interface GroupedBandProps {
  readonly recordRef?: VizBarProps['recordRef'];
  readonly category: string;
  readonly markRef?: ReturnType<typeof useMarkScreen>;
  /** The band's sub-slots, one per group (`bandSlots`), and the highlighted part of each, in the same order. */
  readonly slots: readonly BandSlot<BarDatum>[];
  readonly parts: readonly MarkPart[];
  /** The pointer target over the band's column, or none for a band with no bar. */
  readonly hit: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly extentOf: (value: number) => BarExtent;
  readonly min: number;
  readonly max: number;
  readonly selectedClass: string;
  /** The category is in the view's own keep-set (drawn pressed) or its exclude-set (said excluded). */
  readonly pressed: boolean;
  readonly excluded: boolean;
  readonly showValues: boolean;
  /** The unit the bars are measured in (`VizBar` · `measure`); absent for a count. */
  readonly unit?: string;
  readonly hover?: HoverPort;
  /** The chart's hover voice: each bar says its own rows on pointer and focus. */
  readonly voice: HoverVoice;
  readonly inkOf: (group: string) => string;
  readonly onPress: BarPress;
  readonly onPointerDown: PointerEventHandler;
}

/**
 * ONE CATEGORY'S BAND OF A GROUPED BAR CHART: a bar per group in its sub-slot,
 * each drawn and pressed with the plain bar's own parts (`../barMarks.tsx`).
 *
 * A PRESS SELECTS THE CATEGORY, as a plain bar's does: a point emission carries
 * one field and one value (`clickEmission`), so a press on "East, 2024" lands
 * `region = East`, and every bar of East wears the outline. Each bar's name
 * says so — `East, 2024: 12 — selects East` — so no reader is promised a
 * selection of one group the emission cannot carry.
 */
export function GroupedBand(props: GroupedBandProps): JSX.Element {
  const { category, hit } = props;
  return (
    <>
      {hit === null ? null : <BarHit {...hit} tip={`click to select ${category}`} onPress={props.onPress} onPointerDown={props.onPointerDown} />}
      {props.slots.map((slot, k) => {
        const d = slot.datum;
        if (d === undefined) return null;
        const { share, label } = props.parts[k]!;
        const { y: barY, height: h, visible } = props.extentOf(d.count);
        const colour = props.inkOf(slot.group);
        const hovered = barHover(props.hover, d);
        const said = hoverWords(hovered);
        const count = countWords(share, d.count, props.unit);
        return (
          <g key={slot.group} {...props.voice.both(hovered, `${category} · ${slot.group}`)}>
            <ShareMark share={visibleShare(share, visible)} x={slot.x} y={barY} width={slot.width} height={h} rx={3} colour={colour} />
            <BarButton count={d.count}
              recordRef={props.recordRef?.(d)}
              mark={props.markRef && { bind: props.markRef, category, group: slot.group, min: props.min, max: props.max }}
              selectedClass={props.selectedClass}
              hovered={hovered}
              share={share}
              x={slot.x}
              y={barY}
              width={slot.width}
              height={h}
              fill={colour}
              pressed={props.pressed}
              ariaLabel={`${category}, ${slot.group}: ${count} — selects ${category}${props.excluded ? ' — excluded' : ''}${said === undefined ? '' : ` — ${said}`}`}
              tip={`click to select ${category} · ${slot.group}: ${count}${said === undefined ? '' : ` · ${said}`}`}
              onPress={props.onPress}
              onPointerDown={props.onPointerDown}
            />
            {props.showValues ? (
              <text className="vzf-barval" x={slot.x + slot.width / 2} y={barY - 5} textAnchor="middle">
                {label ?? `${totalText(d.count)}${unitSign(props.unit)}`}
              </text>
            ) : null}
          </g>
        );
      })}
    </>
  );
}
