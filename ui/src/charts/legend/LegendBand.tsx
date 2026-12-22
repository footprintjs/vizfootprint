/**
 * THE LEGEND BAND drawn inside a chart's own SVG: a row of entries, each a
 * swatch and its words, laid out by `./layout.ts`. The line draws its series
 * with it, the scatter its colour groups and the network its kinds of edges (the grouped bar's key shares only
 * the layout; a frame's keys are their own HTML list — see README.md).
 *
 * An entry that carries an action is a toggle button (`aria-pressed`) for the
 * act a press on that group's mark makes. The pressable entries are ONE stop
 * in the tab order (the WAI-ARIA toolbar's roving `tabindex`,
 * `../../primitives/rovingFocus.ts`): Left and Right move between them, Home
 * and End go to the ends, Enter and Space press. A legend with no action and
 * no accessible names is hidden from assistive technology (the line's key: its
 * marks already say their series); one whose entries carry names is a list.
 * In a toolbar an entry with a name and no action (the scatter's "and N more")
 * is a named image, not a button: it is said with its words and counts, and it
 * takes no stop in the tab order.
 */
import type { JSX, KeyboardEvent } from 'react';
import { keyActivates } from '../../primitives/pointSelect.js';
import { useRovingFocus } from '../../primitives/rovingFocus.js';
import { LEGEND_ROW, LINE_SWATCH, entryBox, type layoutLegend } from './layout.js';

/** What a press on an entry does, and how it is said. */
export interface LegendAction {
  readonly label: string;
  readonly pressed: boolean;
  activate(): void;
}

/** One entry as the band draws it. */
export interface LegendItem {
  /** Unique in the band. */
  readonly key: string;
  /** The visible words. */
  readonly text: string;
  /** The swatch's fill; absent = no swatch (the last entry that stands for the groups past the bound). */
  readonly ink?: string;
  /** A short stroke in place of the square, for groups told apart by their line: its class, which gives its colour and width, and its dash. `gap` is the class of a thinner stroke drawn over it, which leaves two lines. Lay such entries out with {@link LINE_SWATCH}. */
  readonly line?: { readonly className: string; readonly dash: string; readonly gap?: string };
  /** The accessible name of an entry with no action (a list item, or a named image inside a toolbar); absent = the entry says nothing beyond its words. */
  readonly name?: string;
  readonly action?: LegendAction;
}

interface LegendBandProps {
  readonly items: readonly LegendItem[];
  readonly layout: ReturnType<typeof layoutLegend>['items'];
  readonly left: number;
  readonly top: number;
  /** The chart's own class for its legend (`vzf-line-legend`, `vzf-scatter-legend`). */
  readonly className: string;
  /** The band's accessible name, read when it is a list or a toolbar. */
  readonly label?: string;
  /** Sentences drawn on their own rows under the entries (a colour two groups share). */
  readonly notes?: readonly string[];
  /** The column the colours stand for. Given, the band carries it as a hook a host finds it by (`[data-vzf="legend"][data-field="<field>"]`), where a pointer shows a look at the whole column. */
  readonly field?: string;
  /** How much larger than usual the words are. The rows and the boxes grow with them. */
  readonly scale?: number;
}

export function LegendBand({ items, layout, left, top, className, label, notes = [], field, scale = 1 }: LegendBandProps): JSX.Element {
  const pressable = items.filter((item) => item.action !== undefined).map((item) => item.key);
  const roving = useRovingFocus({ keys: pressable, orientation: 'horizontal' });
  const listed = pressable.length === 0 && items.some((item) => item.name !== undefined);
  const role = pressable.length > 0 ? 'toolbar' : listed ? 'list' : undefined;
  const middle = 4 * scale + 0.5; // of a stroke: on a pixel, because a thin one between two would look faded
  const rows = layout.reduce((n, item) => Math.max(n, item.row + 1), 0);
  return (
    <g className={`vzf-legend ${className}`} data-vzf="legend" data-field={field} aria-hidden={role === undefined ? true : undefined}
      {...(role === undefined ? {} : { role, 'aria-label': label })}
      {...(role === 'toolbar' ? { 'aria-orientation': 'horizontal' as const } : {})}
      // a press on an entry is the entry's own act: it never starts the chart's brush
      onPointerDown={pressable.length > 0 ? (event) => event.stopPropagation() : undefined}>
      {items.map((item, i) => {
        const place = layout[i]!;
        const pick = item.action;
        const hit = entryBox(place, left, top);
        const own = pick === undefined ? undefined : roving.itemProps(item.key);
        const keys = pick === undefined ? undefined : keyActivates<SVGGElement>(pick.activate);
        return (
          <g key={item.key} transform={`translate(${left + place.x}, ${top + place.row * LEGEND_ROW * scale})`}
            {...(pick !== undefined && own !== undefined && keys !== undefined ? {
              role: 'button', tabIndex: own.tabIndex, ref: own.ref, onFocus: own.onFocus, onBlur: own.onBlur,
              'aria-label': pick.label, 'aria-pressed': pick.pressed, onClick: pick.activate,
              onKeyDown: (event: KeyboardEvent<SVGGElement>) => (roving.onKeyDown(event) ? undefined : keys(event)),
            } : {})}
            {...(pick === undefined && listed ? { role: 'listitem', 'aria-label': item.name ?? item.text } : {})}
            {...(pick === undefined && role === 'toolbar' && item.name !== undefined ? { role: 'img', 'aria-label': item.name } : {})}>
            {pick && <rect className="vzf-key-hit" x={-2} y={-2} width={hit.right - hit.left} height={(hit.bottom - hit.top) * scale} rx={2} fill="transparent" />}
            {item.ink !== undefined && <rect width={8} height={8} rx={2} fill={item.ink} />}
            {item.line && <line className={item.line.className} x1={0} y1={middle} x2={LINE_SWATCH - 6} y2={middle} style={{ strokeDasharray: item.line.dash || 'none' }} />}
            {item.line?.gap && <line className={item.line.gap} x1={0} y1={middle} x2={LINE_SWATCH - 6} y2={middle} />}
            <text className="vzf-tick" x={item.line ? LINE_SWATCH : 12} y={7.5 * scale}>{item.text}</text>
          </g>
        );
      })}
      {notes.map((note, i) => (
        // two notes may read alike; their place is their identity
        <text key={`note ${String(i)}`} className="vzf-tick vzf-legend-note" x={left} y={top + (rows + i) * LEGEND_ROW + 7.5}>{note}</text>
      ))}
    </g>
  );
}
