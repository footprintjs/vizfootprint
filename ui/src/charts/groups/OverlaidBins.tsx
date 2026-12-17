import type { JSX } from 'react';
import { amountText } from '../../primitives/amount.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { edgeLabel, type BinGeom } from '../histogramBins.js';
import { hoverAttrs, hoverClass, hoverWords, markHover, type HoverPort, type HoverVoice } from '../hover/index.js';
import { stepPath } from './steps.js';
import { dashNote, groupDash, groupInk, groupOf, type GroupRead } from './groups.js';
import type { GroupPlan } from './plan.js';
import { SelectedBinOutline } from '../selectedBin.js';

/** What a host hands an overlaid histogram that it draws no part of: a bin's highlighted count. */
interface Highlighted {
  readonly highlightCount?: number | null;
  readonly group?: unknown;
}

/**
 * WHAT AN OVERLAID HISTOGRAM SAYS about its groups, in its warning list: what
 * its plan does not draw (bins naming no group, bins repeating a group's
 * edges), the groups past the last dash (drawn solid), and a highlighted part
 * it was sent and does not draw — outlines have no fill to show a part of, so
 * it is said rather than dropped.
 */
export function overlayNotes(plan: GroupPlan<unknown>, bins: readonly Highlighted[]): string[] {
  const highlighted = bins.some((bin) => bin.highlightCount !== undefined && bin.highlightCount !== null);
  return [
    ...plan.notes,
    dashNote(plan.read),
    highlighted ? `the highlighted part of each bin is not drawn on overlaid outlines — unbind group to see it.` : undefined,
  ].filter((note): note is string => note !== undefined);
}

interface OverlaidBinsProps {
  readonly read: GroupRead;
  /** The buckets a reader presses: one per pair of edges, in edge order (`sharedBins`). */
  readonly bins: readonly BinGeom[];
  /** Every group's bins, as the host sent them. */
  readonly geoms: readonly BinGeom[];
  readonly x: (at: number) => number;
  readonly y: (count: number) => number;
  readonly top: number;
  readonly plot: number;
  readonly plotBottom: number;
  readonly label: string;
  readonly countLabel: string;
  readonly isSelected: (bin: BinGeom) => boolean;
  /** Does a press on this bucket clear the range in force? Its words and `aria-pressed` say this, never the outline. */
  readonly pressClears: (bin: BinGeom) => boolean;
  readonly hover?: HoverPort;
  readonly voice: HoverVoice;
  readonly colorOf?: (group: string) => string;
  readonly onPress: (bin: BinGeom) => void;
}

/**
 * THE GROUPS OF A HISTOGRAM, OVERLAID: one outline step per group over the
 * shared bins (no fill, so every group's shape stays visible where they
 * overlap), each in its own colour and dash; under them, one pressable column
 * per bucket that says every group's count in it. A press or a drag selects
 * the bucket's interval, as on an ordinary histogram — the interval is on the
 * binned column, so it carries no group.
 *
 * A SELECTED BUCKET wears the ordinary histogram's selection: an ink outline,
 * no fill, round the bar it would draw, here as tall as the bucket's tallest
 * group, and never shorter than `MIN_SELECTED_HEIGHT` (`../selectedBin.tsx`), so a
 * bucket whose groups all count zero is still seen selected. It is drawn under
 * the outlines and covers none of them, so every group's shape stays readable
 * in a selection (`.vzf-hist-selected`). The
 * column keeps no paint of its own: it is the press and the words.
 */
export function OverlaidBins(props: OverlaidBinsProps): JSX.Element {
  const { read, geoms, x } = props;
  return (
    <>
      {props.bins.map((bin) => {
        const members = geoms.filter((g) => g.p0 === bin.p0 && g.p1 === bin.p1);
        const range = `${edgeLabel(bin.x0)}–${edgeLabel(bin.x1)}`;
        // each group's count in this bucket, in the groups' order; a group with no bin here is not named
        const counts = read.names.flatMap((name) => members.filter((g) => groupOf(read, g.group) === name).map((g) => `${name}: ${amountText(g.count, props.countLabel)}`)).join(', ');
        const hovered = markHover(props.hover, members.flatMap((g) => g.rowIds ?? []), members.reduce((n, g) => n + g.count, 0));
        const hoverSaid = hoverWords(hovered);
        const sel = props.isSelected(bin);
        const clears = props.pressClears(bin);
        // the selection's height: the bucket's tallest group, where its bar's top would be (`SelectedBinOutline` keeps a least height, so a bucket counting nothing is still seen selected)
        const tallest = Math.max(...members.map((g) => g.count));
        return (
          <g key={`${bin.x0}`} {...props.voice.both(hovered, `${bin.x0}`)}>
            {sel && <SelectedBinOutline x0={x(bin.p0)} x1={x(bin.p1)} top={props.y(tallest)} baseline={props.plotBottom} />}
            <rect
              className={`vzf-hist-hit${hoverClass(hovered)}`}
              {...hoverAttrs(hovered)}
              x={x(bin.p0)}
              y={props.top}
              width={Math.max(1, x(bin.p1) - x(bin.p0))}
              height={props.plot}
              role="button"
              tabIndex={0}
              aria-pressed={clears}
              aria-label={`${props.label} ${range} (${counts})${hoverSaid === undefined ? '' : ` — ${hoverSaid}`}`}
              data-bucket={`${bin.x0}`}
              onKeyDown={keyActivates(() => props.onPress(bin))}
            >
              <title>{`${range} · ${counts}${hoverSaid === undefined ? '' : ` · ${hoverSaid}`} · click to ${clears ? 'clear' : 'select'}`}</title>
            </rect>
          </g>
        );
      })}
      {/* one outline per group these rows hold; a group of the order with no row draws none (its key entry stays) */}
      {read.names.filter((name) => !read.absent.includes(name)).map((name) => (
        <path
          key={name}
          className="vzf-histstep"
          d={stepPath(geoms.filter((g) => groupOf(read, g.group) === name), x, props.y, props.plotBottom)}
          stroke={groupInk(read, name, props.colorOf)}
          strokeDasharray={groupDash(read, name) || undefined}
          data-group={name}
          aria-hidden="true"
        />
      ))}
    </>
  );
}
